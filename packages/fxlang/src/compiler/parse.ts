import type { FxParamValue } from '../types';
import { compileFxLive, type CompiledFxLive, type CompileFxOptions } from './compile';
import {
  createChain,
  fxOptions,
  fxTuple,
  fxParam,
  type FxArg,
  type FxChain,
  type FxDynamicFn,
  type FxEvalContext,
  type FxOptionsArg,
} from './ir';

export class FxParseError extends Error {
  readonly line: number;
  readonly column: number;

  constructor(message: string, line: number, column: number) {
    super(`Fx parse error at line ${line}, col ${column}: ${message}`);
    this.name = 'FxParseError';
    this.line = line;
    this.column = column;
  }
}

type TokenKind =
  | 'ident'
  | 'number'
  | 'string'
  | 'arrow'
  | 'op'
  | 'lparen'
  | 'rparen'
  | 'lbracket'
  | 'rbracket'
  | 'lbrace'
  | 'rbrace'
  | 'dot'
  | 'comma'
  | 'semi'
  | 'question'
  | 'colon'
  | 'assign'
  | 'eof';

interface Token {
  kind: TokenKind;
  value: string;
  line: number;
  col: number;
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let col = 1;

  const advance = () => {
    const ch = source[i++];
    if (ch === '\n') {
      line++;
      col = 1;
    } else {
      col++;
    }
    return ch;
  };

  while (i < source.length) {
    const ch = source[i];
    if (/\s/.test(ch)) {
      advance();
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') advance();
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const startLine = line;
      const startCol = col;
      advance();
      advance();
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) advance();
      if (i >= source.length) throw new FxParseError('Unterminated block comment', startLine, startCol);
      advance();
      advance();
      continue;
    }

    const startLine = line;
    const startCol = col;

    if (ch === '=' && source[i + 1] === '>') {
      advance();
      advance();
      tokens.push({ kind: 'arrow', value: '=>', line: startLine, col: startCol });
      continue;
    }
    if ((ch === '<' || ch === '>') && source[i + 1] === '=') {
      const op = advance() + advance();
      tokens.push({ kind: 'op', value: op, line: startLine, col: startCol });
      continue;
    }

    const singleMap: Record<string, TokenKind> = {
      '(': 'lparen',
      ')': 'rparen',
      '[': 'lbracket',
      ']': 'rbracket',
      '{': 'lbrace',
      '}': 'rbrace',
      '.': 'dot',
      ',': 'comma',
      ';': 'semi',
      '?': 'question',
      ':': 'colon',
      '+': 'op',
      '-': 'op',
      '*': 'op',
      '/': 'op',
      '%': 'op',
      '<': 'op',
      '>': 'op',
      '=': 'assign',
    };
    if (ch in singleMap) {
      advance();
      tokens.push({ kind: singleMap[ch], value: ch, line: startLine, col: startCol });
      continue;
    }

    if (ch === "'" || ch === '"') {
      const quote = advance();
      let str = '';
      while (i < source.length && source[i] !== quote) {
        if (source[i] === '\\' && i + 1 < source.length) {
          advance();
          str += advance();
        } else {
          str += advance();
        }
      }
      if (i >= source.length) throw new FxParseError('Unterminated string literal', startLine, startCol);
      advance();
      tokens.push({ kind: 'string', value: str, line: startLine, col: startCol });
      continue;
    }

    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(source[i + 1] ?? ''))) {
      let num = '';
      while (i < source.length && /[0-9.]/.test(source[i])) num += advance();
      if (source[i] === 'e' || source[i] === 'E') {
        num += advance();
        if (source[i] === '+' || source[i] === '-') num += advance();
        while (i < source.length && /[0-9]/.test(source[i])) num += advance();
      }
      if (Number.isNaN(Number(num))) throw new FxParseError(`Invalid number "${num}"`, startLine, startCol);
      tokens.push({ kind: 'number', value: num, line: startLine, col: startCol });
      continue;
    }

    if (/[a-zA-Z_$]/.test(ch)) {
      let id = '';
      while (i < source.length && /[a-zA-Z0-9_$]/.test(source[i])) id += advance();
      tokens.push({ kind: 'ident', value: id, line: startLine, col: startCol });
      continue;
    }

    throw new FxParseError(`Unexpected character "${ch}"`, startLine, startCol);
  }

  tokens.push({ kind: 'eof', value: '', line, col });
  return tokens;
}

type ScalarExpr = (ctx: FxEvalContext) => number;

const SAFE_MATH_FNS: Record<string, (...args: number[]) => number> = {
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
export interface ParseFxOptions {
  /** Extra bare names the host app supplies in the context (e.g. a crossfade amount). */
  globals?: readonly string[];
}

/** A parsed script: optional `speed = ...` before the chain, then the chain. */
export interface FxProgram {
  readonly chain: FxChain;
  /** Time-rate expression: `time` advances by `dt * speed` each frame (Hydra's `speed`, default 1). */
  readonly speed?: (ctx: FxEvalContext) => number;
}

class FxParser {
  private pos = 0;
  /** Count of context identifiers read so far; a bare argument that reads one becomes dynamic. */
  private ctxRefs = 0;
  private readonly tokens: Token[];
  private readonly globals: ReadonlySet<string>;

  constructor(tokens: Token[], options: ParseFxOptions = {}) {
    this.tokens = tokens;
    this.globals = new Set(options.globals ?? []);
  }

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  private expect(kind: TokenKind, expected?: string): Token {
    const tok = this.peek();
    if (tok.kind !== kind) {
      throw new FxParseError(
        `Expected ${expected ?? kind}, got "${tok.value || tok.kind}"`,
        tok.line,
        tok.col,
      );
    }
    return this.consume();
  }

  parseProgram(): FxProgram {
    let speed: ScalarExpr | undefined;
    // Statements before the chain: `speed = <expr>` (Hydra's global time rate), one or more times.
    while (this.peek().kind === 'ident' && this.peek().value === 'speed' && this.peek(1).kind === 'assign') {
      this.consume();
      this.consume();
      speed = this.parseScalarExpr(null);
      while (this.peek().kind === 'semi') this.consume();
    }
    const chain = this.parseChain();
    while (this.peek().kind === 'semi') this.consume();
    if (this.peek().kind !== 'eof') {
      const tok = this.peek();
      if (tok.kind === 'ident' && tok.value === 'speed' && this.peek(1).kind === 'assign') {
        throw new FxParseError('`speed = ...` goes before the chain', tok.line, tok.col);
      }
      throw new FxParseError(`Unexpected trailing token "${tok.value}"`, tok.line, tok.col);
    }
    return speed ? { chain, speed } : { chain };
  }

  private parseChain(): FxChain {
    let head = this.expect('ident', 'source primitive name').value;
    // Allow optional `fx.` namespace prefix: `fx.osc(...)` or `osc(...)`
    if (head === 'fx' && this.peek().kind === 'dot') {
      this.consume();
      head = this.expect('ident', 'source primitive name after fx.').value;
    }
    const headArgs = this.parseCallArgs();
    let chain = createChain({ primitive: head, upstream: null, args: headArgs });

    while (this.peek().kind === 'dot') {
      this.consume();
      const method = this.expect('ident', 'method name').value;
      const args = this.parseCallArgs();
      if (method === 'out') {
        continue;
      }
      chain = createChain({ primitive: method, upstream: chain.node, args });
    }
    return chain;
  }

  private parseCallArgs(): FxArg[] {
    this.expect('lparen', '(');
    const args: FxArg[] = [];
    if (this.peek().kind !== 'rparen') {
      while (true) {
        args.push(this.parseArg());
        if (this.peek().kind === 'comma') {
          this.consume();
          if (this.peek().kind === 'rparen') break; // allow trailing comma
        } else {
          break;
        }
      }
    }
    this.expect('rparen', ')');
    return args;
  }

  private looksLikeArrow(): boolean {
    // () => ...  OR  (x) => ...  OR  ({ time, kick }) => ...
    if (this.peek().kind !== 'lparen') return false;
    let depth = 0;
    for (let k = 0; k < 32; k++) {
      const t = this.peek(k);
      if (t.kind === 'lparen') depth++;
      else if (t.kind === 'rparen') {
        depth--;
        if (depth === 0) return this.peek(k + 1).kind === 'arrow';
      } else if (t.kind === 'eof') return false;
    }
    return false;
  }

  private parseArg(): FxArg {
    if (this.looksLikeArrow() || (this.peek().kind === 'ident' && this.peek(1).kind === 'arrow')) {
      return this.parseArrowFn();
    }

    if (this.peek().kind === 'lbracket') {
      return this.parseArrayArg();
    }

    if (this.peek().kind === 'lbrace') {
      return this.parseOptionsObject();
    }

    if (this.peek().kind === 'string') {
      return this.consume().value;
    }

    // Named param helper: param('sides', 6) or fxParam('sides', 6)
    if (
      this.peek().kind === 'ident' &&
      (this.peek().value === 'param' || this.peek().value === 'fxParam') &&
      this.peek(1).kind === 'lparen'
    ) {
      this.consume();
      this.expect('lparen', '(');
      const nameTok = this.expect('string', 'parameter name string');
      this.expect('comma', ',');
      const defVal = this.parseStaticValue();
      this.expect('rparen', ')');
      return fxParam(nameTok.value, defVal);
    }

    // Nested chain expression: ident(...) or fx.ident(...); `min(...)`, `sin(...)` etc. start a number expression
    if (
      this.peek().kind === 'ident' &&
      !(this.peek().value in SAFE_MATH_FNS) &&
      (this.peek(1).kind === 'lparen' || (this.peek().value === 'fx' && this.peek(1).kind === 'dot'))
    ) {
      return this.parseChain();
    }

    // Numeric expression: static (`13`, `1.0 + 0.2`) or, when it reads the context (`8 * cycle`,
    // `0.2 + bass`), shorthand for `() => ...`.
    const refs = this.ctxRefs;
    const expr = this.parseScalarExpr(null);
    if (this.ctxRefs !== refs) return (ctx: FxEvalContext) => expr(ctx);
    return expr({ time: 0 });
  }

  private parseStaticArray(): number[] {
    const refs = this.ctxRefs;
    const items = this.parseArrayItems();
    if (this.ctxRefs !== refs) {
      throw new FxParseError('Use () => [...] for an array that reads the context', this.peek().line, this.peek().col);
    }
    return items.map((fn) => fn({ time: 0 }));
  }

  /** True when the `[...]` at the cursor holds a nested `[...]` (a tuple, not a vector). */
  private arrayHasNestedList(): boolean {
    let depth = 0;
    for (let i = 0; this.pos + i < this.tokens.length; i++) {
      const kind = this.peek(i).kind;
      if (kind === 'lbracket') {
        depth++;
        if (depth === 2) return true;
      } else if (kind === 'rbracket') {
        depth--;
        if (depth === 0) return false;
      } else if (kind === 'eof') {
        return false;
      }
    }
    return false;
  }

  /** `[a, [b, c]]`: each item is a full argument (number, expression, list). */
  private parseTupleArg(): FxArg {
    this.expect('lbracket', '[');
    const items: FxArg[] = [];
    while (this.peek().kind !== 'rbracket') {
      items.push(this.parseArg());
      if (this.peek().kind !== 'comma') break;
      this.consume();
    }
    this.expect('rbracket', ']');
    return fxTuple(items);
  }

  /** `[a, b, ...]` where items may read the context; as an argument it becomes dynamic when one does. */
  private parseArrayArg(): FxArg {
    if (this.arrayHasNestedList()) return this.parseTupleArg();
    const refs = this.ctxRefs;
    const items = this.parseArrayItems();
    if (this.ctxRefs !== refs) return (ctx: FxEvalContext) => items.map((fn) => fn(ctx));
    return items.map((fn) => fn({ time: 0 }));
  }

  private parseArrayItems(): ScalarExpr[] {
    this.expect('lbracket', '[');
    const values: ScalarExpr[] = [];
    if (this.peek().kind !== 'rbracket') {
      while (true) {
        const expr = this.parseScalarExpr(null);
        values.push(expr);
        if (this.peek().kind === 'comma') {
          this.consume();
          if (this.peek().kind === 'rbracket') break;
        } else {
          break;
        }
      }
    }
    this.expect('rbracket', ']');
    return values;
  }

  private parseOptionsObject(): FxOptionsArg {
    this.expect('lbrace', '{');
    const entries: Record<string, FxArg> = {};
    if (this.peek().kind !== 'rbrace') {
      while (true) {
        const keyTok = this.peek();
        let key: string;
        if (keyTok.kind === 'ident' || keyTok.kind === 'string') {
          key = this.consume().value;
        } else {
          throw new FxParseError(`Expected option key, got "${keyTok.value || keyTok.kind}"`, keyTok.line, keyTok.col);
        }
        this.expect('colon', ':');
        entries[key] = this.parseArg();
        if (this.peek().kind === 'comma') {
          this.consume();
          if (this.peek().kind === 'rbrace') break; // allow trailing comma
        } else {
          break;
        }
      }
    }
    this.expect('rbrace', '}');
    return fxOptions(entries);
  }

  private parseStaticValue(): FxParamValue {
    if (this.peek().kind === 'lbracket') return this.parseStaticArray();
    return this.parseScalarExpr(null)({ time: 0 });
  }

  private parseArrowFn(): FxDynamicFn {
    const ctxParamName: string | null = null;
    const start = this.peek();
    if (this.peek().kind === 'ident') {
      throw new FxParseError('Arrow functions take no parameter: write `() => music.kick`, `() => time`, ...', start.line, start.col);
    }
    this.expect('lparen', '(');
    if (this.peek().kind !== 'rparen') {
      throw new FxParseError('Arrow functions take no parameter: write `() => music.kick`, `() => time`, ...', start.line, start.col);
    }
    this.expect('rparen', ')');
    this.expect('arrow', '=>');

    if (this.peek().kind === 'lbracket') {
      this.consume();
      const items: ScalarExpr[] = [];
      if (this.peek().kind !== 'rbracket') {
        while (true) {
          items.push(this.parseScalarExpr(ctxParamName));
          if (this.peek().kind === 'comma') {
            this.consume();
            if (this.peek().kind === 'rbracket') break;
          } else {
            break;
          }
        }
      }
      this.expect('rbracket', ']');
      return (ctx) => items.map((fn) => fn(ctx));
    }

    const body = this.parseScalarExpr(ctxParamName);
    return (ctx) => body(ctx);
  }

  private parseScalarExpr(ctxParam: string | null): ScalarExpr {
    return this.parseTernary(ctxParam);
  }

  private parseTernary(ctxParam: string | null): ScalarExpr {
    const cond = this.parseComparison(ctxParam);
    if (this.peek().kind === 'question') {
      this.consume();
      const thenBranch = this.parseScalarExpr(ctxParam);
      this.expect('colon', ':');
      const elseBranch = this.parseScalarExpr(ctxParam);
      return (ctx) => (cond(ctx) ? thenBranch(ctx) : elseBranch(ctx));
    }
    return cond;
  }

  private parseComparison(ctxParam: string | null): ScalarExpr {
    let left = this.parseAdditive(ctxParam);
    while (this.peek().kind === 'op' && ['<', '<=', '>', '>='].includes(this.peek().value)) {
      const op = this.consume().value;
      const right = this.parseAdditive(ctxParam);
      const prev = left;
      if (op === '<') left = (ctx) => (prev(ctx) < right(ctx) ? 1 : 0);
      else if (op === '<=') left = (ctx) => (prev(ctx) <= right(ctx) ? 1 : 0);
      else if (op === '>') left = (ctx) => (prev(ctx) > right(ctx) ? 1 : 0);
      else left = (ctx) => (prev(ctx) >= right(ctx) ? 1 : 0);
    }
    return left;
  }

  private parseAdditive(ctxParam: string | null): ScalarExpr {
    let left = this.parseMultiplicative(ctxParam);
    while (this.peek().kind === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const right = this.parseMultiplicative(ctxParam);
      const prev = left;
      left = op === '+' ? (ctx) => prev(ctx) + right(ctx) : (ctx) => prev(ctx) - right(ctx);
    }
    return left;
  }

  private parseMultiplicative(ctxParam: string | null): ScalarExpr {
    let left = this.parseUnary(ctxParam);
    while (this.peek().kind === 'op' && ['*', '/', '%'].includes(this.peek().value)) {
      const op = this.consume().value;
      const right = this.parseUnary(ctxParam);
      const prev = left;
      if (op === '*') left = (ctx) => prev(ctx) * right(ctx);
      else if (op === '/') left = (ctx) => prev(ctx) / right(ctx);
      else left = (ctx) => prev(ctx) % right(ctx);
    }
    return left;
  }

  private parseUnary(ctxParam: string | null): ScalarExpr {
    if (this.peek().kind === 'op' && (this.peek().value === '-' || this.peek().value === '+')) {
      const op = this.consume().value;
      const inner = this.parseUnary(ctxParam);
      return op === '-' ? (ctx) => -inner(ctx) : inner;
    }
    return this.parsePrimary(ctxParam);
  }

  private parsePrimary(ctxParam: string | null): ScalarExpr {
    const tok = this.peek();
    if (tok.kind === 'number') {
      this.consume();
      const val = Number(tok.value);
      return () => val;
    }
    if (tok.kind === 'lparen') {
      this.consume();
      const inner = this.parseScalarExpr(ctxParam);
      this.expect('rparen', ')');
      return inner;
    }
    if (tok.kind === 'ident') {
      this.consume();
      if (tok.value === 'Math' && this.peek().kind === 'dot') {
        this.consume();
        const propTok = this.expect('ident', 'Math property');
        if (propTok.value === 'PI') return () => Math.PI;
        const fn = SAFE_MATH_FNS[propTok.value];
        if (!fn) throw new FxParseError(`Unsupported Math.${propTok.value}`, propTok.line, propTok.col);
        const args = this.parseScalarCallArgs(ctxParam);
        return (ctx) => fn(...args.map((a) => a(ctx)));
      }
      if (tok.value === 'PI') return () => Math.PI;
      if (tok.value in SAFE_MATH_FNS && this.peek().kind === 'lparen') {
        const fn = SAFE_MATH_FNS[tok.value];
        const args = this.parseScalarCallArgs(ctxParam);
        return (ctx) => fn(...args.map((a) => a(ctx)));
      }
      void ctxParam;
      const key = this.resolveName(tok);
      this.ctxRefs++;
      return (ctx) => Number(ctx[key] ?? 0);
    }
    throw new FxParseError(`Expected expression, got "${tok.value || tok.kind}"`, tok.line, tok.col);
  }

  /** Context key for a name read in an expression (`time`, `music.kick`, `m.kick`, `v.progress`, ...). */
  private resolveName(tok: Token): string {
    const name = tok.value;
    const space = Object.hasOwn(NAMESPACES, name) ? NAMESPACES[name] : undefined;
    if (space && this.peek().kind === 'dot') {
      this.consume();
      const prop = this.expect('ident', `${name} property`);
      const key = Object.hasOwn(space, prop.value) ? space[prop.value] : undefined;
      if (!key) {
        throw new FxParseError(
          `Unknown ${name}.${prop.value}; ${name}.* has ${Object.keys(space).join(', ')}`,
          prop.line,
          prop.col,
        );
      }
      return key;
    }
    if (name === 'time' || this.globals.has(name)) return name;
    if (name === 'speed') {
      throw new FxParseError('`speed` is set with `speed = ...` before the chain, not read in expressions', tok.line, tok.col);
    }
    const known = ['time', 'music.* / m.*', 'visual.* / v.* (inside stitch)', ...this.globals];
    throw new FxParseError(`Unknown name "${name}"; scripts can read ${known.join(', ')}`, tok.line, tok.col);
  }

  private parseScalarCallArgs(ctxParam: string | null): ScalarExpr[] {
    this.expect('lparen', '(');
    const args: ScalarExpr[] = [];
    if (this.peek().kind !== 'rparen') {
      while (true) {
        args.push(this.parseScalarExpr(ctxParam));
        if (this.peek().kind === 'comma') this.consume();
        else break;
      }
    }
    this.expect('rparen', ')');
    return args;
  }
}

/**
 * Parse a Hydra-style visual effect script (zero `eval`, zero `new Function`) into an `FxChain` IR.
 *
 * Example:
 * ```ts
 * parseFxSource(`
 *   osc(13, 0, 1)
 *     .kaleid()
 *     .mask(shape(4, 0.3, 1))
 *     .rotate(() => time)
 *     .out()
 * `)
 * ```
 */
export function parseFxProgram(source: string, options: ParseFxOptions = {}): FxProgram {
  return new FxParser(tokenize(source), options).parseProgram();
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
