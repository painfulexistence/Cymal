import { parse as parseJs } from 'acorn';
import { compileFxLive, type CompiledFxLive, type CompileFxOptions } from './compile';
import {
  inFrame,
  isVisualFn,
  lazyArray,
  lazyObject,
  lazyValue,
  materialize,
  readFrame,
  withOutSink,
} from './frame';
import { createFxSource, fx, fxParam, FX_SOURCE_NAMES, isFxChain, type FxChain, type FxEvalContext } from './ir';
import { FxRegistry, type FxPrimitiveRegistry } from './registry';

export class FxParseError extends Error {
  readonly line: number;
  readonly column: number;

  constructor(message: string, line: number, column: number) {
    // Music and visual code share this error, so the prefix names neither.
    super(`Line ${line}, col ${column}: ${message}`);
    this.name = 'FxParseError';
    this.line = line;
    this.column = column;
  }
}

/** Math helpers a script can call bare (`max(0.35, ...)`) next to `Math.*`. */
const SCALAR_FNS: Record<string, (...args: number[]) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  abs: Math.abs,
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  sqrt: Math.sqrt,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  exp: Math.exp,
  clamp: (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v)),
};

/**
 * Names a script can read. Values arrive in the runtime context under flat keys (the JS chain API
 * reads them the same way); scripts reach music values through `music.*` / `m.*`.
 */
const MUSIC_KEYS: Record<string, string> = {
  energy: 'energy',
  bass: 'bass',
  kick: 'kick',
  snare: 'snare',
  hat: 'hat',
  melody: 'melody',
  bpm: 'bpm',
  cycle: 'cycle',
  seconds: 'songTime',
};
/** Inside `stitch()`: the scene that is playing, through `visual.*` / `v.*`. */
const VISUAL_KEYS: Record<string, string> = {
  progress: 'sceneProgress',
  elapsed: 'sceneTime',
  duration: 'sceneDuration',
};
const NAMESPACES: Record<string, Record<string, string>> = {
  music: MUSIC_KEYS,
  m: MUSIC_KEYS,
  visual: VISUAL_KEYS,
  v: VISUAL_KEYS,
};

/** Names a script may use without declaring them. */
const BUILTIN_NAMES = new Set([
  ...Object.keys(SCALAR_FNS),
  'Math',
  'PI',
  'fx',
  'param',
  'fxParam',
  ...FX_SOURCE_NAMES,
  'undefined',
  'NaN',
  'Infinity',
]);

export interface ParseFxOptions {
  /** Extra bare names the host app supplies in the context (e.g. a crossfade amount). */
  globals?: readonly string[];
  /** Where an undeclared call is looked up as a visual primitive. Default: the built-in `FxRegistry`. */
  registry?: FxPrimitiveRegistry;
}

/** The music half of a snippet: the names its code may call (Strudel's `note`, `s`, `stack`, ...). */
export interface SnippetMusicScope {
  readonly names: readonly string[];
  readonly values: readonly unknown[];
  /** Whether a top-level statement's value is music (e.g. a Strudel pattern). Default: any object that is not a chain. */
  readonly isMusic?: (value: unknown) => boolean;
}

export interface RunSnippetOptions extends ParseFxOptions {
  readonly music: SnippetMusicScope;
}

/** What a snippet made: the visual (if it called `.out()`) and the music values it produced. */
export interface SnippetResult {
  readonly visual: FxProgram | null;
  /** `$:` / `$name:` tracks in order, or else the last top-level music value; empty when there is none. */
  readonly music: readonly unknown[];
}

/** A parsed script: optional `speed = ...` before the chain, then the chain. */
export interface FxProgram {
  readonly chain: FxChain;
  /** Time-rate expression: `time` advances by `dt * speed` each frame (Hydra's `speed`, default 1). */
  readonly speed?: (ctx: FxEvalContext) => number;
}


// ---------------------------------------------------------------------------------------------
// A script is one JavaScript program and runs as one, once. acorn parses it to resolve names and
// find calls; a small source-to-source rewrite (edits on the original text, so positions map back)
// then runs it with `new Function`. The rules:
//   1. Top-level code and music run once, like any JS. `const`, functions, loops and closures are
//      shared by music and visuals.
//   2. `time`, `m.*` / `music.*`, `v.*` / `visual.*` and host globals change every frame and can
//      only be read while a frame is drawn (see ./frame.ts); reading one while the program runs is
//      an error.
//   3. A call's arguments are passed unevaluated. A visual function (`osc`, `.scale`, `scene`, ...)
//      evaluates each once to build the chain and again every frame when it read a per-frame value,
//      so `.scale(1 + m.kick)` and `.scale(pulse())` stay live. Any other function gets plain values.
//   4. Values decide the halves: the chain passed to `.out()` (else the last top-level statement
//      whose value is a chain) is the visual; `$:` lines (else the last top-level statement whose
//      value is music) are the music.
//   5. `speed = <number | () => number>` sets Hydra's time rate.
// ---------------------------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = { type: string; start: number; end: number; loc: { start: { line: number; column: number } }; [key: string]: any };

interface Edit {
  start: number;
  end: number;
  text: string;
  seq: number;
}

/** Where a run of the rewritten program came from: `[outStart, origStart, length, inserted]`. */
type Segment = readonly [number, number, number, boolean];

function isNode(v: unknown): v is N {
  return Boolean(v) && typeof v === 'object' && typeof (v as N).type === 'string';
}

/** Child nodes in positions that evaluate (skips `a.b`'s `b`, an object key, a label). */
function childEntries(node: N): Array<{ child: N; key: string }> {
  const out: Array<{ child: N; key: string }> = [];
  for (const key of Object.keys(node)) {
    if (key === 'loc') continue;
    if (node.type === 'MemberExpression' && key === 'property' && !node.computed) continue;
    if ((node.type === 'Property' || node.type === 'MethodDefinition' || node.type === 'PropertyDefinition') && key === 'key' && !node.computed) continue;
    if ((node.type === 'LabeledStatement' || node.type === 'BreakStatement' || node.type === 'ContinueStatement') && key === 'label') continue;
    const v = node[key];
    if (Array.isArray(v)) {
      for (const item of v) if (isNode(item)) out.push({ child: item, key });
    } else if (isNode(v)) {
      out.push({ child: v, key });
    }
  }
  return out;
}

function patternNames(node: N | null | undefined, into: Set<string>): void {
  if (!node) return;
  switch (node.type) {
    case 'Identifier':
      into.add(node.name);
      break;
    case 'ObjectPattern':
      for (const p of node.properties) patternNames(p.type === 'RestElement' ? p.argument : p.value, into);
      break;
    case 'ArrayPattern':
      for (const e of node.elements) patternNames(e, into);
      break;
    case 'AssignmentPattern':
      patternNames(node.left, into);
      break;
    case 'RestElement':
      patternNames(node.argument, into);
      break;
  }
}

function collectDeclared(node: N, into: Set<string>): void {
  switch (node.type) {
    case 'VariableDeclarator':
      patternNames(node.id, into);
      break;
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
      if (node.id) patternNames(node.id, into);
      for (const p of node.params) patternNames(p, into);
      break;
    case 'ClassDeclaration':
    case 'ClassExpression':
      if (node.id) patternNames(node.id, into);
      break;
    case 'CatchClause':
      patternNames(node.param, into);
      break;
  }
  for (const { child } of childEntries(node)) collectDeclared(child, into);
}

function isSpeedAssignment(stmt: N): boolean {
  return (
    stmt.type === 'ExpressionStatement' &&
    stmt.expression.type === 'AssignmentExpression' &&
    stmt.expression.operator === '=' &&
    stmt.expression.left.type === 'Identifier' &&
    stmt.expression.left.name === 'speed'
  );
}

/** An argument the call can pass as it is: a literal, a function, `undefined`. */
function isRawArg(arg: N): boolean {
  switch (arg.type) {
    case 'Literal':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
      return true;
    case 'TemplateLiteral':
      return arg.expressions.length === 0;
    case 'UnaryExpression':
      return (arg.operator === '-' || arg.operator === '+') && arg.argument.type === 'Literal';
    case 'Identifier':
      return arg.name === 'undefined';
    default:
      return false;
  }
}

class FxTransformer {
  private readonly edits: Edit[] = [];
  private readonly declared = new Set<string>();
  private readonly globals: ReadonlySet<string>;
  private readonly musicNames: ReadonlySet<string>;
  private readonly registry: FxPrimitiveRegistry;
  /** An empty registry (nothing registered yet) can't tell visual names apart, so every call is accepted. */
  private readonly checkVisualNames: boolean;
  private readonly source: string;
  private readonly ast: N;
  private seq = 0;
  segments: Segment[] = [];

  // No parameter properties: the standalone CLI loads this file with Node's strip-only TypeScript mode.
  constructor(source: string, ast: N, options: ParseFxOptions, musicNames: readonly string[]) {
    this.source = source;
    this.ast = ast;
    this.globals = new Set(options.globals ?? []);
    this.musicNames = new Set(musicNames);
    this.registry = options.registry ?? FxRegistry;
    this.checkVisualNames = this.registry.list().length > 0;
    collectDeclared(ast, this.declared);
  }

  private fail(message: string, node: N): never {
    throw new FxParseError(message, node.loc.start.line, node.loc.start.column + 1);
  }

  private insert(pos: number, text: string): void {
    this.edits.push({ start: pos, end: pos, text, seq: this.seq++ });
  }

  /** Replace `[start, end)`, keeping its line breaks so lines stay where they were. */
  private replace(start: number, end: number, text: string): void {
    const breaks = this.source.slice(start, end).replace(/[^\n]/g, '');
    this.edits.push({ start, end, text: breaks + text, seq: this.seq++ });
  }

  /** The rewritten program body, ready to run inside a function. */
  run(): string {
    for (const stmt of this.ast.body as N[]) {
      if (isSpeedAssignment(stmt)) {
        const expr = stmt.expression;
        const read = this.directRead(expr.right);
        if (read) {
          const text = this.source.slice(read.start, read.end);
          this.fail(`\`speed = ...\` runs once, so it can't read "${text}": write speed = () => ...`, read);
        }
        this.replace(expr.start, expr.right.start, '__setSpeed(');
        this.visit(expr.right);
        this.insert(expr.right.end, ')');
      } else if (stmt.type === 'LabeledStatement' && (stmt.label.name as string).startsWith('$') && stmt.body.type === 'ExpressionStatement') {
        // `$: note("c")` -> `__track(note("c"))`
        const expr = stmt.body.expression;
        this.replace(stmt.start, expr.start, '__track(');
        this.visit(expr);
        this.insert(expr.end, ')');
      } else if (stmt.type === 'ExpressionStatement' && !stmt.directive) {
        this.insert(stmt.expression.start, '__stmt(');
        this.visit(stmt.expression);
        this.insert(stmt.expression.end, ')');
      } else {
        this.visit(stmt);
      }
    }
    return this.apply();
  }

  private apply(): string {
    // At one position: insertions before a replacement, then in creation order (an opener is made
    // before what it wraps, a closer after).
    const edits = [...this.edits].sort((a, b) => {
      if (a.start !== b.start) return a.start - b.start;
      const aIns = a.end === a.start;
      const bIns = b.end === b.start;
      if (aIns !== bIns) return aIns ? -1 : 1;
      return a.seq - b.seq;
    });
    let out = '';
    let cursor = 0;
    const copy = (to: number) => {
      if (to > cursor) {
        this.segments.push([out.length, cursor, to - cursor, false]);
        out += this.source.slice(cursor, to);
      }
    };
    for (const e of edits) {
      copy(e.start);
      this.segments.push([out.length, e.start, e.text.length, true]);
      out += e.text;
      cursor = Math.max(cursor, e.end);
    }
    copy(this.source.length);
    return out;
  }

  private isDeclared(name: string): boolean {
    return this.declared.has(name);
  }

  /** `m.kick`-style read of an undeclared namespace: checked here, read at run time. */
  private isNamespaceRead(node: N): boolean {
    if (node.type !== 'MemberExpression') return false;
    const obj = node.object;
    if (obj.type !== 'Identifier' || !Object.hasOwn(NAMESPACES, obj.name) || this.isDeclared(obj.name)) return false;
    const space = NAMESPACES[obj.name];
    if (node.computed || node.property.type !== 'Identifier') {
      this.fail(`Read ${obj.name}.* by name, e.g. ${obj.name}.${Object.keys(space)[0]}`, node);
    }
    const prop = node.property.name as string;
    if (!Object.hasOwn(space, prop)) {
      this.fail(`Unknown ${obj.name}.${prop}; ${obj.name}.* has ${Object.keys(space).join(', ')}`, node.property);
    }
    return true;
  }

  private isFrameName(name: string): boolean {
    return !this.isDeclared(name) && (name === 'time' || this.globals.has(name));
  }

  /** A per-frame read evaluated right away (not inside a function), or null. */
  private directRead(node: N): N | null {
    if (node.type === 'Identifier' && this.isFrameName(node.name)) return node;
    if (this.isNamespaceRead(node)) return node;
    if (node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression') return null;
    for (const { child } of childEntries(node)) {
      const found = this.directRead(child);
      if (found) return found;
    }
    return null;
  }

  /** How a name in an evaluated position resolves, or a parse error when it is unknown. */
  private resolve(node: N, callee: boolean): string | null {
    const name = node.name as string;
    if (this.isDeclared(name)) return null;
    if (name === 'speed') this.fail('`speed` is set with `speed = ...`, not read in expressions', node);
    if (this.isFrameName(name)) return `__frame.${name}`;
    if (this.musicNames.has(name) || KNOWN_NAMES.has(name)) return null;
    // An undeclared call is a visual source: `osc(10)` -> `__fx.osc(10)`. Anything else is a mistake
    // (a typo, or a strudel.cc function this app doesn't provide, e.g. `samples(...)`): say so here
    // rather than let it become a visual that fails to compile without a position.
    if (callee) {
      if (name === 'stitch' || name === 'scene' || !this.checkVisualNames || this.registry.listByName(name).length > 0) {
        return `__fx.${name}`;
      }
      this.fail(`Unknown function "${name}": it is neither a music function this app provides nor a visual primitive`, node);
    }
    const known = ['time', 'music.* / m.*', 'visual.* / v.* (inside stitch)', ...this.globals];
    this.fail(`Unknown name "${name}"; scripts can read ${known.join(', ')}`, node);
  }

  private visit(node: N): void {
    switch (node.type) {
      case 'Identifier': {
        const to = this.resolve(node, false);
        if (to) this.replace(node.start, node.end, to);
        return;
      }
      case 'MemberExpression':
        if (this.isNamespaceRead(node)) return;
        break;
      case 'Property':
        if (node.shorthand && node.value.type === 'Identifier') {
          const to = this.resolve(node.value, false);
          if (to) this.replace(node.start, node.end, `${node.key.name}: ${to}`);
          return;
        }
        break;
      case 'ChainExpression':
        // `a?.b(x)`: optional calls keep their own semantics; their arguments are plain values.
        this.visitPlain(node);
        return;
      case 'CallExpression':
        this.visitCall(node);
        return;
    }
    for (const { child } of childEntries(node)) this.visit(child);
  }

  /** Visit without rewriting calls (inside `?.` chains). */
  private visitPlain(node: N): void {
    if (node.type === 'CallExpression') {
      if (node.callee.type === 'Identifier') {
        const to = this.resolve(node.callee, true);
        if (to) this.replace(node.callee.start, node.callee.end, to);
      } else {
        this.visit(node.callee);
      }
      for (const a of node.arguments as N[]) this.visit(a);
      return;
    }
    if (node.type === 'MemberExpression' && this.isNamespaceRead(node)) return;
    if (node.type === 'Identifier') {
      this.visit(node);
      return;
    }
    for (const { child } of childEntries(node)) this.visitPlain(child);
  }

  private visitCall(node: N): void {
    const callee = node.callee;
    const args = node.arguments as N[];
    const resolveCallee = () => {
      if (callee.type === 'Identifier') {
        const to = this.resolve(callee, true);
        if (to) this.replace(callee.start, callee.end, to);
      } else {
        this.visit(callee);
      }
    };
    // Calls whose arguments are all literals or functions, spread calls, and odd callees
    // (`super(...)`, a parenthesised callee) run as written.
    const plain =
      args.every(isRawArg) ||
      args.some((a) => a.type === 'SpreadElement') ||
      callee.type === 'Super' ||
      !this.calleeAbutsParen(node);
    if (plain) {
      resolveCallee();
      for (const a of args) this.visit(a);
      return;
    }
    const paren = this.parenOf(node);
    const label = JSON.stringify(this.calleeLabel(callee));
    if (callee.type === 'MemberExpression') {
      // `obj.f(a)` -> `__callm(obj, "f", [__L(() => (a))], ".f")`
      this.insert(node.start, '__callm(');
      if (this.isNamespaceRead(callee.object)) {
        // `m.kick(...)`: not callable, but report it as JS would, at run time.
      } else {
        this.visit(callee.object);
      }
      if (callee.computed) {
        this.replace(callee.object.end, callee.property.start, ', ');
        this.visit(callee.property);
        this.replace(callee.property.end, paren + 1, ', [');
      } else {
        this.replace(callee.object.end, paren + 1, `, ${JSON.stringify(callee.property.name)}, [`);
      }
    } else {
      // `f(a)` -> `__call(f, [__L(() => (a))], "f")`
      this.insert(node.start, '__call(');
      resolveCallee();
      this.replace(callee.end, paren + 1, ', [');
    }
    this.replace(node.end - 1, node.end, `], ${label})`);
    for (const a of args) this.visitArg(a);
  }

  /** Position of the call's `(`. */
  private parenOf(node: N): number {
    const from = node.callee.end;
    return this.source.indexOf('(', from);
  }

  /** Only whitespace between the callee and `(` (not `(a.b)(x)` or a comment holding a paren). */
  private calleeAbutsParen(node: N): boolean {
    const paren = this.parenOf(node);
    return paren !== -1 && /^\s*$/.test(this.source.slice(node.callee.end, paren));
  }

  private calleeLabel(callee: N): string {
    if (callee.type === 'MemberExpression' && !callee.computed) return `.${callee.property.name}`;
    const text = this.source.slice(callee.start, callee.end).replace(/\s+/g, ' ');
    return text.length > 40 ? `${text.slice(0, 37)}...` : text;
  }

  /** One argument: passed as it is, or unevaluated so a visual function can make it live. */
  private visitArg(arg: N): void {
    if (isRawArg(arg)) {
      this.visit(arg);
      return;
    }
    if (arg.type === 'ObjectExpression' && (arg.properties as N[]).every((p) => p.type === 'Property' && p.kind === 'init' && !p.method)) {
      this.insert(arg.start, '__O(');
      for (const prop of arg.properties as N[]) {
        if (prop.computed) this.visit(prop.key);
        if (prop.shorthand) {
          const name = prop.key.name as string;
          const to = this.resolve(prop.value, false) ?? name;
          this.replace(prop.start, prop.end, `${name}: __L(() => (${to}))`);
        } else {
          this.visitArg(prop.value);
        }
      }
      this.insert(arg.end, ')');
      return;
    }
    if (arg.type === 'ArrayExpression' && (arg.elements as Array<N | null>).every((e) => e && e.type !== 'SpreadElement')) {
      this.insert(arg.start, '__A(');
      for (const e of arg.elements as N[]) this.visitArg(e);
      this.insert(arg.end, ')');
      return;
    }
    this.insert(arg.start, '__L(() => (');
    this.visit(arg);
    this.insert(arg.end, '))');
  }
}

/** Names the program can use without declaring them (JS globals, math helpers, the runtime). */
const KNOWN_NAMES = new Set([
  ...BUILTIN_NAMES,
  ...Object.keys(NAMESPACES),
  'Number',
  'Array',
  'Object',
  'JSON',
  'String',
  'Boolean',
  'Symbol',
  'Map',
  'Set',
  'Error',
  'console',
  'isFinite',
  'isNaN',
  'parseFloat',
  'parseInt',
]);

const RUNTIME_NAMES = [
  'fx', '__fx', '__frame', 'm', 'music', 'v', 'visual',
  '__L', '__O', '__A', '__call', '__callm', '__stmt', '__track', '__setSpeed',
  'param', 'fxParam', 'PI', ...FX_SOURCE_NAMES, ...Object.keys(SCALAR_FNS),
];
/**
 * Every name a snippet's runtime gives meaning to: the runtime's own names, `time`, `speed`, the math
 * helpers and every registered visual function. A tool that invents names (e.g. `golfSnippet`) must avoid them.
 */
export function fxReservedNames(): Set<string> {
  const names = new Set<string>([...RUNTIME_NAMES, ...Object.keys(NAMESPACES), 'time', 'speed']);
  for (const def of FxRegistry.list()) names.add(def.name);
  return names;
}

/** Names a music scope may not take (its own math helpers may shadow `sin` etc.). */
const RESERVED_SNIPPET_NAMES = new Set(
  RUNTIME_NAMES.filter((n) => n.startsWith('__') || n === 'fx' || Object.hasOwn(NAMESPACES, n)).concat('time'),
);

interface Transformed {
  readonly code: string;
  readonly source: string;
  readonly segments: readonly Segment[];
}

function transformFxSource(source: string, options: ParseFxOptions, musicNames: readonly string[] = []): Transformed {
  let ast: N;
  try {
    ast = parseJs(source, {
      ecmaVersion: 'latest',
      sourceType: 'script',
      locations: true,
    }) as unknown as N;
  } catch (err) {
    const loc = (err as { loc?: { line: number; column: number } }).loc;
    if (err instanceof SyntaxError && loc) {
      let message = err.message.replace(/\s*\(\d+:\d+\)\s*$/, '');
      // Older songs ended with `return <pattern>`; like strudel.cc, a snippet has no top-level return.
      if (/'return' outside of function/.test(message)) {
        message = '`return` is not needed at the top level: remove it';
      }
      throw new FxParseError(message, loc.line, loc.column + 1);
    }
    throw err;
  }
  const t = new FxTransformer(source, ast, options, musicNames);
  const code = t.run();
  return { code, source, segments: t.segments };
}

/** The script's own line and column for an error thrown while its program ran (V8 stacks), or null. */
function locate(err: unknown, t: Transformed, prefix: number): { line: number; column: number } | null {
  const stack = (err as { stack?: string })?.stack;
  const m = stack && /<anonymous>:(\d+):(\d+)/.exec(stack);
  if (!m) return null;
  // `new Function` puts the body on line 3: `function anonymous(<params>\n) {\n<body>`.
  const line = Number(m[1]) - 2;
  const column = Number(m[2]) - 1;
  const body = t.code;
  let offset = -prefix;
  for (let l = 1, i = 0; l < line; l++) {
    i = body.indexOf('\n', i) + 1;
    if (i === 0) return null;
    offset = i;
  }
  offset += column + (line === 1 ? 0 : 0);
  if (offset < 0) offset = 0;
  let orig = 0;
  for (const [outStart, origStart, len, inserted] of t.segments) {
    if (offset < outStart) break;
    orig = inserted ? origStart : origStart + Math.min(offset - outStart, len);
  }
  const before = t.source.slice(0, orig);
  const lineNo = before.split('\n').length;
  return { line: lineNo, column: orig - (before.lastIndexOf('\n') + 1) + 1 };
}

interface RunResult {
  readonly visual: FxProgram | null;
  readonly tracks: unknown[];
  readonly music: unknown;
  readonly hasMusic: boolean;
}

/** `m` / `music` / `v` / `visual`: per-frame values, readable while a frame is drawn. */
function frameNamespace(label: string, keys: Record<string, string>): object {
  const ns = {};
  for (const [prop, key] of Object.entries(keys)) {
    Object.defineProperty(ns, prop, { get: () => readFrame(key, `${label}.${prop}`), enumerable: true });
  }
  return Object.freeze(ns);
}

const defaultIsMusic = (v: unknown) =>
  v !== null && (typeof v === 'object' || typeof v === 'function') && !isFxChain(v);

function runTransformed(t: Transformed, options: ParseFxOptions, music?: SnippetMusicScope): RunResult {
  let outChain: FxChain | undefined;
  let lastChain: FxChain | undefined;
  let speed: ((ctx: FxEvalContext) => number) | undefined;
  const tracks: unknown[] = [];
  let lastMusic: unknown;
  let hasMusic = false;
  const isMusic = music ? (music.isMusic ?? defaultIsMusic) : () => false;

  const frame = {};
  for (const name of ['time', ...(options.globals ?? [])]) {
    Object.defineProperty(frame, name, { get: () => readFrame(name, name), enumerable: true });
  }
  const call = (f: unknown, args: unknown[], label: string) => {
    if (typeof f !== 'function') throw new TypeError(`${label} is not a function`);
    return isVisualFn(f) ? f(...args) : f(...args.map(materialize));
  };
  const callm = (obj: unknown, key: PropertyKey, args: unknown[], label: string) => {
    if (obj === null || obj === undefined) throw new TypeError(`Cannot call ${label} on ${obj}`);
    const f = (obj as Record<PropertyKey, unknown>)[key];
    if (typeof f !== 'function') throw new TypeError(`${label} is not a function`);
    return Reflect.apply(f, obj, isVisualFn(f) ? args : args.map(materialize));
  };
  const runtime: Record<string, unknown> = {
    fx,
    __fx: fx,
    __frame: frame,
    m: frameNamespace('m', MUSIC_KEYS),
    music: frameNamespace('music', MUSIC_KEYS),
    v: frameNamespace('v', VISUAL_KEYS),
    visual: frameNamespace('visual', VISUAL_KEYS),
    __L: lazyValue,
    __O: lazyObject,
    __A: lazyArray,
    __call: call,
    __callm: callm,
    __stmt: (value: unknown) => {
      if (isFxChain(value)) lastChain = value;
      else if (isMusic(value)) {
        lastMusic = value;
        hasMusic = true;
      }
      return value;
    },
    __track: (p: unknown) => {
      tracks.push(p);
      return p;
    },
    __setSpeed: (value: unknown) => {
      if (outChain) throw new Error('`speed = ...` goes before the chain\'s .out()');
      if (typeof value === 'number') {
        speed = () => value;
      } else if (typeof value === 'function') {
        const fn = value as (ctx: FxEvalContext) => unknown;
        speed = (ctx) => Number(inFrame(ctx, () => fn(ctx)));
      } else {
        throw new Error('`speed` is a number or a function, e.g. speed = () => 0.7 + m.energy');
      }
      return value;
    },
    param: fxParam,
    fxParam,
    PI: Math.PI,
    // Hydra's picture sources: fresh for every run, so an image never outlives the script that set it
    ...Object.fromEntries(FX_SOURCE_NAMES.map((name) => [name, createFxSource(name)])),
    ...SCALAR_FNS,
  };
  const musicParamIdx = music?.names.indexOf('param') ?? -1;
  if (musicParamIdx >= 0) runtime.param = music!.values[musicParamIdx];
  // A music name that is also a runtime name (a math helper) is dropped: strict mode forbids duplicate parameters.
  const musicNames = (music?.names ?? []).filter((n) => !RUNTIME_NAMES.includes(n));
  const musicValues = musicNames.map((n) => music!.values[music!.names.indexOf(n)]);
  // The body sits in a block, so a script may declare a name the runtime passes in (`const n = 4`).
  const prefix = '"use strict";{';
  const run = new Function(...musicNames, ...RUNTIME_NAMES, `${prefix}${t.code}\n}`) as (...args: unknown[]) => unknown;
  try {
    withOutSink(
      (c) => {
        outChain = c as FxChain;
      },
      () => run(...musicValues, ...RUNTIME_NAMES.map((n) => runtime[n])),
    );
  } catch (err) {
    if (err instanceof FxParseError) throw err;
    const at = locate(err, t, prefix.length);
    if (!at) throw err;
    const message = err instanceof Error ? err.message : String(err);
    throw new FxParseError(message, at.line, at.column);
  }
  const chain = outChain ?? lastChain;
  const visual = chain ? (speed ? { chain, speed } : { chain }) : null;
  return { visual, tracks, music: lastMusic, hasMusic };
}

function runProgram(t: Transformed, options: ParseFxOptions): FxProgram {
  const { visual } = runTransformed(t, options);
  if (!visual) {
    throw new FxParseError('The script makes no chain; end it with a visual chain, e.g. osc(10).out()', 1, 1);
  }
  return visual;
}

/**
 * Run one snippet that holds both music and visuals in one JavaScript scope, the way strudel.cc
 * runs Strudel and Hydra together. `options.music` supplies the music half's names (e.g. Strudel's
 * `note`, `s`, `stack`) and how to recognise a music value. The visual is the chain passed to
 * `.out()` (else the last top-level chain); the music is the `$:` / `$name:` tracks, or else the
 * last top-level statement whose value is music.
 */
export function runSnippet(source: string, options: RunSnippetOptions): SnippetResult {
  const reserved = options.music.names.filter((n) => RESERVED_SNIPPET_NAMES.has(n));
  if (reserved.length) throw new Error(`Music scope names clash with the visual runtime: ${reserved.join(', ')}`);
  const { visual, tracks, music, hasMusic } = runTransformed(
    transformFxSource(source, options, options.music.names),
    options,
    options.music,
  );
  return { visual, music: tracks.length ? tracks : hasMusic ? [music] : [] };
}

/**
 * Parse a Hydra-style visual effect script into an `FxChain` IR. The script is JavaScript, run once
 * (see above): `const`, functions and loops work, and arguments of visual functions that read
 * `time`, `music.*` / `m.*` or `visual.*` / `v.*` are re-evaluated every frame.
 *
 * Example:
 * ```ts
 * parseFxSource(`
 *   osc(13, 0, 1)
 *     .kaleid()
 *     .mask(shape(4, 0.3, 1))
 *     .rotate(time * 0.1)
 *     .out()
 * `)
 * ```
 */
export function parseFxProgram(source: string, options: ParseFxOptions = {}): FxProgram {
  return runProgram(transformFxSource(source, options), options);
}

export function parseFxSource(source: string, options: ParseFxOptions = {}): FxChain {
  return parseFxProgram(source, options).chain;
}

/**
 * Convenience pipeline: parse a Hydra-style script string -> `FxChain` -> `compileFxLive()`
 * returning a JSON-safe dual-backend `FxPassList` + per-frame dynamic binding evaluator.
 */
export function compileFxSource(source: string, options: CompileFxOptions & ParseFxOptions = {}): CompiledFxLive {
  const { chain, speed } = parseFxProgram(source, options);
  const live = compileFxLive(chain, options);
  return speed ? { ...live, speed } : live;
}
