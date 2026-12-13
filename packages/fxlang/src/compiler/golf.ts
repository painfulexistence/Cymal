// Shortens a snippet for showing and sharing (the "fits in a tweet" view): it renames the snippet's own
// names to the shortest free ones and drops comments and spaces, without changing what the code does.
//
// acorn parses the snippet once; renames are edits on the original text (like the snippet rewrite in
// ./parse.ts), then the tokenizer re-emits the tokens with only the spaces and line breaks they need.
// A few KB of code take about a millisecond, so it runs on every change; the last result is cached.
import { parse as parseJs, tokenizer, type Token } from 'acorn';
import { fxReservedNames } from './parse';

export interface GolfOptions {
  /**
   * Names that mean something to whatever runs the code (e.g. the music language's functions). A new name
   * is never one of them, nor of fxlang's own (`fxReservedNames`), nor of any name the snippet uses.
   */
  readonly isReserved?: (name: string) => boolean;
  /**
   * Shorter spellings the language that runs the code accepts for the same thing, e.g. a method
   * `lpf` → `lp`, or a global function `sound` → `s`. Only pass true aliases: the golfed code calls the
   * alias instead. A method is aliased in calls (`x.lpf(…)`), unless either name is a visual function;
   * a global only where the snippet doesn't declare either name.
   */
  readonly aliases?: {
    readonly methods?: Readonly<Record<string, string>>;
    readonly globals?: Readonly<Record<string, string>>;
  };
}

export interface GolfResult {
  /** The short code. */
  readonly code: string;
  /** Its length in UTF-16 code units (what `code.length` gives). */
  readonly length: number;
  /** Old name → new name, for the variables that were renamed (aliased globals included). */
  readonly renames: ReadonlyMap<string, string>;
  /** Method name → the alias it was written as. */
  readonly methods: ReadonlyMap<string, string>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = { type: string; start: number; end: number; [key: string]: any };

const KEYWORDS = new Set(
  (
    'break case catch class const continue debugger default delete do else export extends false finally for ' +
    'function if import in instanceof new null return super switch this throw true try typeof var void while ' +
    'with yield let static enum await implements package protected interface private public async of get set ' +
    'undefined NaN Infinity arguments eval'
  ).split(' '),
);

const parseOptions = { ecmaVersion: 'latest', sourceType: 'script' } as const;

function isNode(v: unknown): v is N {
  return Boolean(v) && typeof v === 'object' && typeof (v as N).type === 'string';
}

/** Calls `visit` on every node, with the key it sits under in its parent. */
function walk(node: N, visit: (node: N, parent: N | null, key: string) => void, parent: N | null = null, key = ''): void {
  visit(node, parent, key);
  for (const k of Object.keys(node)) {
    const v = node[k];
    if (Array.isArray(v)) {
      for (const item of v) if (isNode(item)) walk(item, visit, node, k);
    } else if (isNode(v)) {
      walk(v, visit, node, k);
    }
  }
}

/** Whether an identifier at this spot names a variable (not a property, a key or a label). */
function isVariable(parent: N | null, key: string): boolean {
  if (!parent) return true;
  if (parent.type === 'MemberExpression' && key === 'property' && !parent.computed) return false;
  if (
    (parent.type === 'Property' || parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') &&
    key === 'key' &&
    !parent.computed
  ) {
    return false;
  }
  if (
    (parent.type === 'LabeledStatement' || parent.type === 'BreakStatement' || parent.type === 'ContinueStatement') &&
    key === 'label'
  ) {
    return false;
  }
  if (parent.type === 'MetaProperty') return false;
  return true;
}

function bindingNames(node: N | null | undefined, into: Set<string>): void {
  if (!node) return;
  switch (node.type) {
    case 'Identifier':
      into.add(node.name);
      break;
    case 'ObjectPattern':
      for (const p of node.properties) bindingNames(p.type === 'RestElement' ? p.argument : p.value, into);
      break;
    case 'ArrayPattern':
      for (const e of node.elements) bindingNames(e, into);
      break;
    case 'AssignmentPattern':
      bindingNames(node.left, into);
      break;
    case 'RestElement':
      bindingNames(node.argument, into);
      break;
  }
}

/** `_`, `$`, a … z, A … Z, then two characters (the second may be a digit), and so on. */
function* freshNames(): Generator<string> {
  const first = '_$abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const rest = first + '0123456789';
  yield* first;
  for (let len = 2; ; len++) {
    const idx = new Array<number>(len).fill(0);
    for (;;) {
      yield first[idx[0]] + idx.slice(1).map((i) => rest[i]).join('');
      let i = len - 1;
      while (i >= 0) {
        idx[i]++;
        if (idx[i] < (i === 0 ? first.length : rest.length)) break;
        idx[i] = 0;
        i--;
      }
      if (i < 0) break;
    }
  }
}

/** The shortest spelling of a decimal number literal with the same value, or `raw` when none is shorter. */
function shortNumber(raw: string, value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return raw;
  if (!/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(raw) || /^0\d/.test(raw)) return raw;
  const candidates = [String(value).replace('e+', 'e').replace(/^0\./, '.')];
  if (Number.isInteger(value)) {
    const digits = String(value);
    const zeros = digits.length - digits.replace(/0+$/, '').length;
    if (zeros > 0 && !digits.includes('e')) candidates.push(`${digits.slice(0, -zeros)}e${zeros}`);
  }
  let best = raw;
  for (const c of candidates) if (c.length < best.length && Number(c) === value) best = c;
  return best;
}

const WORD = /[\w$\u0080-\uffff]/;

/** Whether two tokens printed side by side would read as something else. */
function needsSpace(prev: string, next: string, prevIsPlainNumber: boolean): boolean {
  const a = prev[prev.length - 1];
  const b = next[0];
  if (WORD.test(a) && WORD.test(b)) return true;
  if ((a === '+' || a === '-') && b === a) return true;
  if (a === '/' && (b === '/' || b === '*')) return true;
  if (a === '<' && b === '!') return true;
  if (prevIsPlainNumber && b === '.') return true;
  return false;
}

/** Whether a function's body uses what an arrow function would bind differently. */
function usesOwnBindings(fn: N): boolean {
  let found = false;
  walk(fn.body, (node) => {
    if (node.type === 'ThisExpression' || node.type === 'Super' || node.type === 'MetaProperty') found = true;
    if (node.type === 'Identifier' && node.name === 'arguments') found = true;
  });
  return found;
}

/**
 * `function f(a) { return a * 2 }` → `let f=a=>a*2` (and `{ … }` bodies kept as blocks), for function
 * declarations that are only used after they are declared (or inside themselves) and use no `this`,
 * `arguments` or `new.target`. A pass on its own, before the renames.
 */
function arrowFunctions(code: string): string {
  const ast = parseJs(code, parseOptions) as unknown as N;
  const fns: N[] = [];
  walk(ast, (node, parent) => {
    if (node.type !== 'FunctionDeclaration' || node.async || node.generator || !node.id) return;
    if (!parent || !Array.isArray(parent.body)) return;
    if (!usesOwnBindings(node)) fns.push(node);
  });
  if (fns.length === 0) return code;
  // Where each name is read
  const reads = new Map<string, number[]>();
  walk(ast, (node, parent, key) => {
    if (node.type === 'Identifier' && isVariable(parent, key) && !(parent?.type === 'FunctionDeclaration' && key === 'id')) {
      const list = reads.get(node.name) ?? [];
      list.push(node.start);
      reads.set(node.name, list);
    }
  });
  const edits: Array<{ start: number; end: number; text: string }> = [];
  for (const fn of fns) {
    const name = fn.id.name as string;
    const early = (reads.get(name) ?? []).some((at) => at < fn.start);
    if (early) continue;
    const params = fn.params.map((p: N) => code.slice(p.start, p.end));
    const head = params.length === 1 && fn.params[0].type === 'Identifier' ? params[0] : `(${params.join(',')})`;
    const stmts = fn.body.body as N[];
    let body: string;
    if (stmts.length === 1 && stmts[0].type === 'ReturnStatement' && stmts[0].argument) {
      const arg = stmts[0].argument as N;
      const text = code.slice(arg.start, arg.end);
      body = arg.type === 'ObjectExpression' || arg.type === 'SequenceExpression' ? `(${text})` : text;
    } else {
      body = code.slice(fn.body.start, fn.body.end);
    }
    edits.push({ start: fn.start, end: fn.end, text: `let ${name}=${head}=>${body}\n` });
  }
  // Nested functions inside a converted one keep their text (the outer edit wins)
  edits.sort((a, b) => a.start - b.start);
  const kept: typeof edits = [];
  for (const e of edits) if (!kept.length || e.start >= kept[kept.length - 1].end) kept.push(e);
  let out = code;
  for (const e of kept.reverse()) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

/** Statements that end in a block and need no `;` before the next one. */
const BLOCK_ENDED = new Set([
  'IfStatement', 'ForStatement', 'ForInStatement', 'ForOfStatement', 'WhileStatement', 'FunctionDeclaration',
  'ClassDeclaration', 'TryStatement', 'SwitchStatement', 'BlockStatement',
]);

function golfUncached(source: string, options: GolfOptions): GolfResult {
  const code = arrowFunctions(source);
  const ast = parseJs(code, parseOptions) as unknown as N;

  // The snippet's own names, how often each is used, and every name it uses at all
  const declared = new Set<string>();
  const used = new Set<string>();
  const counts = new Map<string, number>();
  const assigned = new Set<string>();
  const refs: Array<{ node: N; shorthand: boolean }> = [];
  const methodAliases = options.aliases?.methods ?? {};
  const calls: N[] = [];
  walk(ast, (node, parent, key) => {
    switch (node.type) {
      case 'MemberExpression':
        if (
          !node.computed &&
          !node.optional &&
          node.property.type === 'Identifier' &&
          parent?.type === 'CallExpression' &&
          key === 'callee' &&
          !parent.optional
        ) {
          calls.push(node);
        }
        break;
      case 'VariableDeclarator':
        bindingNames(node.id, declared);
        break;
      case 'AssignmentExpression':
        bindingNames(node.left, assigned);
        break;
      case 'UpdateExpression':
        bindingNames(node.argument, assigned);
        break;
      case 'FunctionDeclaration':
      case 'FunctionExpression':
      case 'ArrowFunctionExpression':
        if (node.id) declared.add(node.id.name);
        for (const p of node.params) bindingNames(p, declared);
        break;
      case 'ClassDeclaration':
      case 'ClassExpression':
        if (node.id) declared.add(node.id.name);
        break;
      case 'CatchClause':
        bindingNames(node.param, declared);
        break;
      case 'Identifier':
        if (!isVariable(parent, key)) break;
        used.add(node.name);
        counts.set(node.name, (counts.get(node.name) ?? 0) + 1);
        // `{ a }` (an object or a destructuring pattern): the key must stay `a` when `a` is renamed
        refs.push({ node, shorthand: Boolean(parent?.type === 'Property' && parent.shorthand && key === 'value') });
        break;
      case 'AssignmentPattern':
        // `{ a = 1 }`: the shorthand's value is this pattern, and its `left` the identifier
        if (parent?.type === 'Property' && parent.shorthand && node.left.type === 'Identifier') {
          (node.left as N).__shorthand = true;
        }
        break;
    }
  });

  const reservedFx = fxReservedNames();
  const renames = new Map<string, string>();

  // Aliases first: they take names (`s`) that new names must then avoid
  const globalAliases = options.aliases?.globals ?? {};
  for (const name of [...used]) {
    const alias = Object.hasOwn(globalAliases, name) ? globalAliases[name] : undefined;
    if (alias && alias.length < name.length && !declared.has(name) && !declared.has(alias)) {
      renames.set(name, alias);
      used.add(alias);
    }
  }
  const methods = new Map<string, string>();
  const finalMethod = (prop: string): string => {
    const alias = Object.hasOwn(methodAliases, prop) ? methodAliases[prop] : undefined;
    if (!alias || alias.length >= prop.length || reservedFx.has(prop) || reservedFx.has(alias)) return prop;
    methods.set(prop, alias);
    return alias;
  };

  const taken = (name: string) =>
    used.has(name) || KEYWORDS.has(name) || reservedFx.has(name) || Boolean(options.isReserved?.(name));
  const fresh = freshNames();
  let pending = fresh.next().value as string;
  const nextFree = (): string => {
    while (taken(pending)) pending = fresh.next().value as string;
    const name = pending;
    used.add(name);
    pending = fresh.next().value as string;
    return name;
  };
  const peekLength = (): number => {
    while (taken(pending)) pending = fresh.next().value as string;
    return pending.length;
  };

  // Most-used names get the shortest new names. A name is renamed only when that makes it shorter, and
  // every new name is one the snippet doesn't use, so renaming by name keeps every scope's meaning.
  const byUse = [...declared].sort(
    (a, b) => (counts.get(b) ?? 0) * (b.length - 1) - (counts.get(a) ?? 0) * (a.length - 1) || a.localeCompare(b),
  );
  for (const name of byUse) {
    if (peekLength() >= name.length) continue;
    renames.set(name, nextFree());
  }

  // Hoisted names: `let N=note` for a global called often enough, `let G='gain'` for a method, which then
  // reads `x[G](…)`. Only where it pays off, and never for visual functions (their calls are compiled).
  const hoisted: string[] = [];
  // Only names the runtime is known to define (the caller's reserved ones), never assigned to
  const freeCalls = new Map<string, number>();
  for (const { node } of refs) {
    const name = node.name as string;
    if (declared.has(name) || renames.has(name) || reservedFx.has(name) || assigned.has(name)) continue;
    if (!options.isReserved?.(name)) continue;
    freeCalls.set(name, (freeCalls.get(name) ?? 0) + 1);
  }
  const globalCandidates = [...freeCalls]
    .sort((a, b) => b[1] * b[0].length - a[1] * a[0].length);
  for (const [name, k] of globalCandidates) {
    const x = peekLength();
    if (k * (name.length - x) - (name.length + x + 2) <= 0) continue;
    const short = nextFree();
    renames.set(name, short);
    hoisted.push(`${short}=${name}`);
  }
  const methodUses = new Map<string, number>();
  for (const call of calls) {
    const name = finalMethod(call.property.name);
    if (reservedFx.has(name)) continue;
    methodUses.set(name, (methodUses.get(name) ?? 0) + 1);
  }
  const bracketed = new Map<string, string>();
  for (const [name, k] of [...methodUses].sort((a, b) => b[1] * b[0].length - a[1] * a[0].length)) {
    const x = peekLength();
    // `.name` k times vs `[X]` k times plus `,X='name'`
    if (k * (name.length + 1) - (k * (x + 2) + name.length + x + 4) <= 0) continue;
    const short = nextFree();
    bracketed.set(name, short);
    hoisted.push(`${short}='${name}'`);
  }

  const edits = refs
    .filter(({ node }) => renames.has(node.name))
    .map(({ node, shorthand }) => {
      const to = renames.get(node.name)!;
      const keepKey = shorthand || node.__shorthand;
      return { start: node.start as number, end: node.end as number, text: keepKey ? `${node.name}:${to}` : to };
    });
  for (const call of calls) {
    const name = finalMethod(call.property.name);
    const short = bracketed.get(name);
    if (short) edits.push({ start: call.object.end, end: call.property.end, text: `[${short}]` });
    else if (name !== call.property.name) edits.push({ start: call.property.start, end: call.property.end, text: name });
  }
  edits.sort((a, b) => b.start - a.start);
  let renamed = code;
  for (const e of edits) renamed = renamed.slice(0, e.start) + e.text + renamed.slice(e.end);
  if (hoisted.length) {
    // Into the first top-level declaration when nothing before it uses them, else a line of their own
    const first = (ast.body as N[]).find((st) => st.type === 'VariableDeclaration' && st.kind !== 'var');
    const short = new Set(hoisted.map((h) => h.slice(0, h.indexOf('='))));
    const usedBefore =
      !first ||
      edits.some((e) => e.end <= first.start && /^\[?[\w$]+\]?$/.test(e.text) && short.has(e.text.replace(/[[\]]/g, '')));
    if (usedBefore) {
      renamed = `let ${hoisted.join(',')}\n${renamed}`;
    } else {
      // `edits` were applied from the end, so text before `first` still has its original positions
      const at = first.start + first.kind.length;
      renamed = `${renamed.slice(0, at)} ${hoisted.join(',')},${renamed.slice(at)}`;
    }
  }

  // Where a statement ends without a `;`, and which declarations join the one before them (`let a=1,b=2`)
  const statementEnds = new Map<number, boolean>();
  const joins = new Set<number>();
  walk(parseJs(renamed, parseOptions) as unknown as N, (node) => {
    if (/Statement$|Declaration$/.test(node.type)) {
      statementEnds.set(node.end, !BLOCK_ENDED.has(node.type) || statementEnds.get(node.end) === true);
    }
    if (Array.isArray(node.body)) {
      const body = node.body as N[];
      for (let i = 1; i < body.length; i++) {
        const a = body[i - 1];
        const b = body[i];
        if (a.type === 'VariableDeclaration' && b.type === 'VariableDeclaration' && a.kind !== 'var' && b.kind !== 'var') {
          joins.add(b.start);
        }
      }
    }
  });

  let out = '';
  let prevText = '';
  let prevEnd = 0;
  let prevIsPlainNumber = false;
  const tokens: Token[] = [...tokenizer(renamed, parseOptions)];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    let text = renamed.slice(tok.start, tok.end);
    const label = tok.type.label;
    if (joins.has(tok.start)) {
      // `let a=1;let b=2` → `let a=1,b=2`: drop the separator and this keyword
      out = out.replace(/[;\n]$/, '');
      out += ',';
      prevText = ',';
      prevEnd = tok.end;
      prevIsPlainNumber = false;
      continue;
    }
    if (label === ',' && /^[)\]}]$/.test(renamed.slice(tokens[i + 1]?.start ?? 0, tokens[i + 1]?.end ?? 0)) && !/^[,[(]$/.test(prevText)) {
      // A trailing comma: `f(a,)` → `f(a)` (not an array hole: `[a,,]` keeps both)
      prevEnd = tok.end;
      continue;
    }
    if (label === 'const') text = 'let';
    else if (label === 'true') text = '!0';
    else if (label === 'false') text = '!1';
    else if (label === 'num' && tokens[i + 1]?.type.label !== '.') {
      text = shortNumber(text, (tok as Token & { value?: unknown }).value);
    } else if (label === 'string' && text[0] === '"' && !text.includes('\\')) {
      // Double quotes are mini-notation, where any run of spaces is one space
      text = text.replace(/\s{2,}/g, ' ');
    }
    if (out) {
      const gap = renamed.slice(prevEnd, tok.start);
      const lineBreak = /[\n\r\u2028\u2029]/.test(gap);
      if (lineBreak && statementEnds.has(prevEnd) && label !== ';' && label !== '}') {
        // One line: statements run on, joined by `;` where they need one
        if (statementEnds.get(prevEnd)) out += ';';
        else if (needsSpace(prevText, text, prevIsPlainNumber)) out += ' ';
      } else if (needsSpace(prevText, text, prevIsPlainNumber)) {
        out += ' ';
      }
    }
    out += text;
    prevText = text;
    prevEnd = tok.end;
    prevIsPlainNumber = label === 'num' && /^\d+$/.test(text);
  }
  out = out.replace(/;$/, '');
  out = factor(out, (name) => KEYWORDS.has(name) || reservedFx.has(name) || Boolean(options.isReserved?.(name)));

  return { code: out, length: out.length, renames, methods };
}

/**
 * The hacker pass, on the one-line code: what repeats becomes a short name declared up front.
 *   - the tail of a method chain → `F=x=>x.s("pad").lp(2e3)`, used as `F(note("c3"))`;
 *   - a call chain around one literal → `G=x=>s(x).room(.3)`, used as `G("bd*4")`;
 *   - a literal → `a=.35`.
 * Each step takes the repeat that saves the most and is applied while it saves anything (ties too: they
 * look the part). A piece is only moved when every variable it reads is declared at the top level or not
 * at all, so it means the same inside the new function; literal arguments are plain values either way.
 */
function factor(code: string, reserved: (name: string) => boolean): string {
  const blocked = new Set<string>();
  for (let step = 0; step < 200; step++) {
    let ast: N;
    try {
      ast = parseJs(code, parseOptions) as unknown as N;
    } catch {
      return code;
    }
    const idents = new Set(code.match(/[A-Za-z_$][\w$]*/g) ?? []);
    const fresh = freshNames();
    let name = fresh.next().value as string;
    while (idents.has(name) || reserved(name)) name = fresh.next().value as string;

    // Where each name is declared below the top level (parameters, inner declarations, catch bindings)
    const inner = new Map<string, number[]>();
    const noteInner = (node: N | null | undefined) => {
      const names = new Set<string>();
      bindingNames(node, names);
      for (const n of names) (inner.get(n) ?? inner.set(n, []).get(n)!).push(node!.start);
    };
    // Variables read, with position
    const reads: N[] = [];
    let unsafe: Array<[number, number]> = [];
    walk(ast, (node, parent, key) => {
      if (node.type === 'Identifier' && isVariable(parent, key)) reads.push(node);
      if (node.type === 'VariableDeclarator' && !(parent && ast.body.includes(parent))) noteInner(node.id);
      if (/Function/.test(node.type)) {
        for (const prm of node.params) noteInner(prm);
        if (node.id && node.type !== 'FunctionDeclaration') noteInner(node.id);
      }
      if (node.type === 'CatchClause') noteInner(node.param);
      if (node.type === 'ThisExpression' || node.type === 'Super' || node.type === 'MetaProperty' || node.type === 'AwaitExpression' || node.type === 'YieldExpression') {
        unsafe.push([node.start, node.end]);
      }
      if (node.type === 'Identifier' && node.name === 'arguments') unsafe.push([node.start, node.end]);
    });
    // A region (minus a hole) can move into a top-level function when nothing in it reads a name that is
    // also declared below the top level outside it, and it has no `this` / `arguments` / `await`.
    const movable = (a: number, b: number, hole?: N): boolean => {
      if (unsafe.some(([x, y]) => x < b && a < y)) return false;
      for (const r of reads) {
        if (r.start < a || r.end > b || (hole && r.start >= hole.start && r.end <= hole.end)) continue;
        const sites = inner.get(r.name);
        if (sites?.some((at) => at < a || at >= b)) return false;
        if (r.name === 'x') return false;
      }
      return true;
    };

    type Cand = { key: string; def: string; uses: Array<[number, number, string]> };
    const cands = new Map<string, Cand>();
    const add = (key: string, def: string, use: [number, number, string]) => {
      if (blocked.has(key)) return;
      const c = cands.get(key) ?? cands.set(key, { key, def, uses: [] }).get(key)!;
      c.uses.push(use);
    };
    walk(ast, (node, parent, key) => {
      if (node.type === 'Literal' && !node.regex && !(parent?.type === 'Property' && key === 'key') && !(parent?.type === 'ExpressionStatement' && typeof node.value === 'string')) {
        const raw = code.slice(node.start, node.end);
        add('L' + raw, raw, [node.start, node.end, '']);
      }
      if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression') return;
      const links: N[] = [];
      let cur: N = node;
      while (cur.type === 'CallExpression' && cur.callee.type === 'MemberExpression') {
        links.push(cur);
        cur = cur.callee.object;
      }
      for (let k = 1; k <= links.length; k++) {
        const obj: N = links[k - 1].callee.object;
        if (obj.type !== 'CallExpression' && obj.type !== 'Identifier') continue;
        const tail = code.slice(obj.end, node.end);
        if (movable(obj.end, node.end)) add('S' + tail, 'x=>x' + tail, [node.start, node.end, code.slice(obj.start, obj.end)]);
      }
      // The whole chain around one literal argument of its first call
      if (cur.type === 'CallExpression' && cur.callee.type === 'Identifier' && cur.arguments.length === 1 && cur.arguments[0].type === 'Literal') {
        const arg: N = cur.arguments[0];
        const pre = code.slice(cur.start, arg.start);
        const post = code.slice(arg.end, node.end);
        if (movable(cur.start, node.end, arg)) add('H' + pre + '\0' + post, 'x=>' + pre + 'x' + post, [node.start, node.end, code.slice(arg.start, arg.end)]);
      }
    });

    // Non-overlapping uses (outer first: `walk` visits a chain before the chains inside it)
    let best: { cand: Cand; uses: Array<[number, number, string]>; gain: number } | null = null;
    for (const cand of cands.values()) {
      const uses: Array<[number, number, string]> = [];
      for (const u of cand.uses) if (!uses.some(([a, b]) => u[0] < b && a < u[1])) uses.push(u);
      if (uses.length < 2) continue;
      const literal = cand.key[0] === 'L';
      const was = uses.reduce((sum, [a, b]) => sum + (b - a), 0);
      const now = uses.reduce((sum, [, , arg]) => sum + (literal ? name.length : name.length + 2 + arg.length), 0);
      const gain = was - now - (name.length + 2 + cand.def.length);
      if (gain >= 0 && (!best || gain > best.gain)) best = { cand, uses, gain };
    }
    if (!best) return code;
    const literal = best.cand.key[0] === 'L';
    let next = code;
    for (const [a, b, arg] of [...best.uses].sort((x, y) => y[0] - x[0])) {
      next = next.slice(0, a) + (literal ? name : `${name}(${arg})`) + next.slice(b);
    }
    const decl = `${name}=${best.cand.def}`;
    next = next.startsWith('let ') ? `let ${decl},${next.slice(4)}` : `let ${decl};${next}`;
    try {
      parseJs(next, parseOptions);
      code = next;
    } catch {
      blocked.add(best.cand.key);
    }
  }
  return code;
}

let cache: { code: string; options: GolfOptions; result: GolfResult } | null = null;

/**
 * Shortens a snippet without changing what it does: renames its own variables, functions and parameters
 * to the shortest free names, writes methods and globals with the shortest aliases it is given, turns `const` into `let`, shortens number literals, collapses spaces in
 * double-quoted (mini-notation) strings, and drops comments and every space and line break that isn't
 * needed. Strings, property names, labels (`$:`) and names the snippet doesn't declare are kept.
 * Throws the parser's `SyntaxError` when the snippet doesn't parse.
 */
export function golfSnippet(code: string, options: GolfOptions = {}): GolfResult {
  if (cache && cache.code === code && cache.options.isReserved === options.isReserved && cache.options.aliases === options.aliases) {
    return cache.result;
  }
  const result = golfUncached(code, options);
  cache = { code, options, result };
  return result;
}
