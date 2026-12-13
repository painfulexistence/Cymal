// Per-frame values and lazy visual arguments: the runtime half of "a script is one JS program".
//
// A script runs once. `time`, `m.*` / `music.*`, `v.*` / `visual.*` and host globals change every
// frame, so they can only be read while a frame is drawn (`inFrame`). An argument to a visual
// function arrives here unevaluated (a `Lazy` the script transform made); the visual function
// evaluates it once to build the chain and, if that evaluation read a per-frame value, turns it into
// a function the renderer calls every frame. Anything else (music, helpers, Math) receives plain
// values (`materialize`).
//
// No imports from ./ir: ir.ts calls `toVisualArg` while building chains, so values are recognised by
// their marker fields instead.
import type { FxEvalContext } from './ir';

/** Reading a per-frame value while the program runs (top-level code, music), not while drawing. */
export class FrameReadError extends Error {
  constructor(label: string) {
    super(
      `"${label}" changes every frame, so it can only be read while a frame is drawn: in a visual argument ` +
        `(e.g. .scale(1 + ${label})) or a () => function. Top-level code and music run once.`,
    );
    this.name = 'FrameReadError';
  }
}

type FrameState = { readonly mode: 'frame'; readonly ctx: FxEvalContext } | { readonly mode: 'probe'; reads: boolean };
let state: FrameState | null = null;

/** The value of a per-frame name; `label` is how the script wrote it (`m.kick`, `time`). */
export function readFrame(key: string, label: string): number {
  if (state === null) throw new FrameReadError(label);
  if (state.mode === 'probe') {
    state.reads = true;
    return 0;
  }
  const v = state.ctx[key];
  return typeof v === 'number' ? v : Number(v ?? 0);
}

/** Run `fn` while drawing a frame with `ctx`: per-frame names read from it. */
export function inFrame<T>(ctx: FxEvalContext, fn: () => T): T {
  const prev = state;
  state = { mode: 'frame', ctx };
  try {
    return fn();
  } finally {
    state = prev;
  }
}

/** Evaluate `fn` once, noting whether it read a per-frame value (those read as 0 here). */
function probe(fn: () => unknown): { value: unknown; reads: boolean } {
  const prev = state;
  const s: FrameState = { mode: 'probe', reads: false };
  state = s;
  try {
    return { value: fn(), reads: s.reads };
  } catch (err) {
    // Arithmetic on a per-frame 0 may throw (an index, a division the script guards later): it is live.
    if (s.reads) return { value: undefined, reads: true };
    throw err;
  } finally {
    state = prev;
  }
}

// ---------------------------------------------------------------------------------------------
// Lazy arguments. The transform wraps a call's arguments: an expression as `__L(() => expr)`, an
// object literal as `__O({ key: <arg> })`, an array literal as `__A([<arg>, ...])`.
// ---------------------------------------------------------------------------------------------

const LAZY = Symbol('fx.lazy');
type Lazy =
  | { readonly [LAZY]: 'value'; readonly get: () => unknown }
  | { readonly [LAZY]: 'object'; readonly entries: Record<string, unknown> }
  | { readonly [LAZY]: 'array'; readonly items: readonly unknown[] };

function isLazy(v: unknown): v is Lazy {
  return Boolean(v) && typeof v === 'object' && LAZY in (v as object);
}

export const lazyValue = (get: () => unknown): Lazy => ({ [LAZY]: 'value', get });
export const lazyObject = (entries: Record<string, unknown>): Lazy => ({ [LAZY]: 'object', entries });
export const lazyArray = (items: readonly unknown[]): Lazy => ({ [LAZY]: 'array', items });

/** The plain value of an argument, for a function that is not visual. */
export function materialize(v: unknown): unknown {
  if (!isLazy(v)) return v;
  switch (v[LAZY]) {
    case 'value':
      return v.get();
    case 'object':
      return Object.fromEntries(Object.entries(v.entries).map(([k, x]) => [k, materialize(x)]));
    case 'array':
      return v.items.map(materialize);
  }
}

// ---------------------------------------------------------------------------------------------
// Visual functions: fx sources and chain methods carry a marker so a call knows to hand them the
// lazy arguments.
// ---------------------------------------------------------------------------------------------

const VISUAL = Symbol('fx.visual');

export function markVisual<F extends (...args: never[]) => unknown>(fn: F): F {
  (fn as unknown as Record<symbol, boolean>)[VISUAL] = true;
  return fn;
}

export function isVisualFn(fn: unknown): boolean {
  return typeof fn === 'function' && (fn as unknown as Record<symbol, boolean>)[VISUAL] === true;
}

/** Values a chain is built from (a chain, a named param, an option or tuple, an enum string, an object). */
function isStructure(v: unknown): boolean {
  if (typeof v === 'string') return true;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return true;
}

const asParam = (v: unknown) => (typeof v === 'boolean' ? Number(v) : v);

const FRAME_FN = Symbol('fx.frameFn');

/** A function argument, called every frame with the frame's context (and per-frame names readable). */
function frameFn(fn: (ctx: FxEvalContext) => unknown): (ctx: FxEvalContext) => unknown {
  if ((fn as unknown as Record<symbol, boolean>)[FRAME_FN]) return fn;
  const wrapped = (ctx: FxEvalContext) => asParam(inFrame(ctx, () => fn(ctx)));
  (wrapped as unknown as Record<symbol, boolean>)[FRAME_FN] = true;
  return wrapped;
}

/**
 * One argument of a visual function, as the IR stores it: built once, or a per-frame function when
 * evaluating it read `time`, `m.*`, `v.*` or a host global.
 */
export function toVisualArg(arg: unknown): unknown {
  if (!isLazy(arg)) return typeof arg === 'function' ? frameFn(arg as (ctx: FxEvalContext) => unknown) : arg;
  switch (arg[LAZY]) {
    case 'object':
      return {
        __fxOptions: true,
        entries: Object.fromEntries(Object.entries(arg.entries).map(([k, x]) => [k, toVisualArg(x)])),
      };
    case 'array':
      // A list holding a list (`[2, [1, 1, 1]]`) is several arguments in one slot; a flat one is a vector.
      if (arg.items.some((x) => isLazy(x) && x[LAZY] === 'array')) {
        return { __fxTuple: true, items: arg.items.map(toVisualArg) };
      }
      return toVisualArg(lazyValue(() => arg.items.map(materialize)));
    case 'value': {
      const { value, reads } = probe(arg.get);
      if (typeof value === 'function') return frameFn(value as (ctx: FxEvalContext) => unknown);
      if (isStructure(value)) {
        if (reads) {
          throw new Error(
            'This argument builds a chain (or an option, a name), which happens once, so it cannot read time, m.* or v.*. ' +
              'Read them in a number argument inside it.',
          );
        }
        return value;
      }
      if (!reads) return asParam(value);
      const get = arg.get;
      const live = (ctx: FxEvalContext) => asParam(inFrame(ctx, get));
      (live as unknown as Record<symbol, boolean>)[FRAME_FN] = true;
      return live;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// `.out()`: the program run in progress collects the chain it is called on.
// ---------------------------------------------------------------------------------------------

let outSink: ((chain: unknown) => void) | null = null;

export function emitOut(chain: unknown): void {
  outSink?.(chain);
}

/** Run `fn` with `.out()` calls going to `sink`. */
export function withOutSink<T>(sink: (chain: unknown) => void, fn: () => T): T {
  const prev = outSink;
  outSink = sink;
  try {
    return fn();
  } finally {
    outSink = prev;
  }
}
