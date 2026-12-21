import type { FxParamValue } from '../types';
import {
  createChain,
  isFxChain,
  isFxDynamicFn,
  isFxOptionsArg,
  isFxTupleArg,
  type FxArg,
  type FxChain,
  type FxEvalContext,
  type FxNode,
} from './ir';

/**
 * `stitch(scene(chain, duration, { fadeIn, fadeOut }), ...).<shared tail>.out()`
 *
 * A stitch starts a chain: the script's own, or one another chain takes as an argument
 * (`src(s0).ascii().blend(stitch(...).filmGrain(), 0.6).out()`). There is one in a script.
 *
 * Each scene compiles to its own pass list: the script with the scene's chain where the stitch is. A runtime
 * (`FxScenePlayer` in `@cymal/pixi-effect`) picks the active one by song time and passes the
 * scene's position into the bindings (scripts read it as `v.progress`, `v.elapsed`, `v.duration`).
 * Durations and fades are seconds, read against the frame context each time, so `8 * m.cycle`
 * follows the song's cycle length. A fade is `seconds` (from / to black) or `[seconds, [r, g, b, a?]]`, where `a` is its strength.
 */

/** Values every scene's bindings can read on top of the host's context. */
export interface FxScenePosition {
  /** Index of the active scene. */
  index: number;
  /** Seconds since the active scene began. */
  sceneTime: number;
  /** 0..1 through the active scene. */
  sceneProgress: number;
  /** 0..1 visibility from the scene's `fadeIn` (0 at the cut, 1 once faded in; 1 when none). */
  sceneFadeIn: number;
  /** 0..1 visibility from the scene's `fadeOut` (0 at the scene's end; 1 when none). */
  sceneFadeOut: number;
  /** Length of the active scene in seconds. */
  sceneDuration: number;
  /** How many times the stitch has looped. */
  loop: number;
}

export interface FxSceneLive<TLive> {
  readonly live: TLive;
  /** Seconds, evaluated against the frame context. */
  duration(ctx: FxEvalContext): number;
  fadeIn(ctx: FxEvalContext): number;
  fadeOut(ctx: FxEvalContext): number;
}

export interface FxArrangement<TLive> {
  readonly scenes: readonly FxSceneLive<TLive>[];
  /** Where `songSeconds` falls; the arrangement loops past its end. */
  locate(songSeconds: number, ctx: FxEvalContext): FxScenePosition;
}

const SCENE_OPTION_KEYS = new Set(['fadeIn', 'fadeOut']);

function rootOf(node: FxNode): FxNode {
  let cur = node;
  while (cur.upstream) cur = cur.upstream;
  return cur;
}

/**
 * The chains `node`'s chain takes as arguments, at any of its steps. A stitch's own arguments are its
 * scenes, and are left out: what is in them is checked when they are compiled.
 */
function operandsOf(node: FxNode): FxNode[] {
  const operands: FxNode[] = [];
  for (let cur: FxNode | null = node; cur; cur = cur.upstream) {
    if (cur.upstream === null && cur.primitive === 'stitch') break;
    for (const arg of cur.args) if (isFxChain(arg)) operands.push(arg.node);
  }
  return operands;
}

/** The chains that start with `stitch(...)`: `node`'s own, and those among its arguments, however deep. */
function stitchedChains(node: FxNode): FxNode[] {
  const below = operandsOf(node).flatMap(stitchedChains);
  return rootOf(node).primitive === 'stitch' ? [node, ...below] : below;
}

/** True when the chain starts with `stitch(...)`, or takes a chain that does as an argument. */
export function isArrangedChain(chain: FxChain): boolean {
  return stitchedChains(chain.node).length > 0;
}

/** `node` with each chain that starts with `stitch(...)` put through `replace`; the same node when it has none. */
function mapStitched(node: FxNode, replace: (stitched: FxNode) => FxNode): FxNode {
  if (rootOf(node).primitive === 'stitch') return replace(node);
  const upstream = node.upstream ? mapStitched(node.upstream, replace) : null;
  let changed = upstream !== node.upstream;
  const args = node.args.map((arg) => {
    if (!isFxChain(arg)) return arg;
    const next = mapStitched(arg.node, replace);
    if (next === arg.node) return arg;
    changed = true;
    return createChain(next);
  });
  return changed ? { primitive: node.primitive, upstream, args } : node;
}

/** `{ ... }` from the parser (`fxOptions`) or a plain object from the JS builder. */
function optionEntries(arg: FxArg): Record<string, FxArg> | null {
  if (isFxOptionsArg(arg)) return arg.entries;
  if (arg && typeof arg === 'object' && !Array.isArray(arg) && !isFxChain(arg) && !('__fxParam' in arg)) {
    return arg as unknown as Record<string, FxArg>;
  }
  return null;
}

function toSeconds(arg: FxArg | undefined, what: string, fallback: number): (ctx: FxEvalContext) => number {
  if (arg === undefined) return () => fallback;
  if (typeof arg === 'number') return () => arg;
  if (isFxDynamicFn(arg)) {
    return (ctx) => {
      const v = arg(ctx) as FxParamValue;
      return typeof v === 'number' ? v : Number(v[0] ?? fallback);
    };
  }
  throw new Error(`scene(): ${what} must be a number of seconds or an expression (e.g. 8 * m.cycle).`);
}

/** Replace the `stitch(...)` root of `node` with `replacement`, keeping everything chained after it. */
function spliceRoot(node: FxNode, replacement: FxNode): FxNode {
  if (node.upstream === null) return replacement;
  return { primitive: node.primitive, upstream: spliceRoot(node.upstream, replacement), args: node.args };
}

type Rgba = [number, number, number, number];
const BLACK: Rgba = [0, 0, 0, 1];

/** A fade option: `seconds` (black) or `[seconds, colour]`, from the parser or the JS builder. */
function readFade(arg: FxArg | undefined, what: string, scene: number): { seconds: FxArg | undefined; color: Rgba } {
  if (arg === undefined) return { seconds: undefined, color: BLACK };
  const items = isFxTupleArg(arg) ? arg.items : Array.isArray(arg) && arg.some(Array.isArray) ? (arg as unknown as FxArg[]) : null;
  if (!items) return { seconds: arg, color: BLACK };
  const [seconds, color] = items;
  if (items.length !== 2 || !Array.isArray(color) || color.length < 3 || color.some((c) => typeof c !== 'number')) {
    throw new Error(`scene ${scene}: ${what} is seconds or [seconds, [r, g, b, a?]] (e.g. ${what}: [1.5, [1, 1, 1, 0.85]]).`);
  }
  const [r, g, b, a = 1] = color as number[];
  return { seconds, color: [r, g, b, a] };
}

/**
 * Blend toward a solid colour by `(1 - <envelope>) * alpha`, appended only for the fades a scene has.
 * The colour's alpha is the fade's strength: `[1, 1, 1, 0.85]` peaks at 85% white over the picture.
 */
function withFade(node: FxNode, color: Rgba, envelope: 'sceneFadeIn' | 'sceneFadeOut'): FxNode {
  const [r, g, b, a] = color;
  const solid = createChain({ primitive: 'solid', upstream: null, args: [r, g, b, 1] });
  return { primitive: 'blend', upstream: node, args: [solid, (ctx: FxEvalContext) => (1 - (ctx[envelope] ?? 1)) * a] };
}

const smooth = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

export function compileArrangement<TLive>(chain: FxChain, compileScene: (chain: FxChain) => TLive): FxArrangement<TLive> {
  const stitched = stitchedChains(chain.node);
  if (stitched.length > 1) throw new Error('A script has one stitch(): put every scene in it.');
  const root = rootOf(stitched[0]);
  if (root.args.length === 0) throw new Error('stitch() needs at least one scene(chain, seconds).');

  const scenes = root.args.map((arg, i): FxSceneLive<TLive> => {
    const sceneNode = isFxChain(arg) ? arg.node : null;
    if (!sceneNode || sceneNode.primitive !== 'scene' || sceneNode.upstream !== null) {
      throw new Error(`stitch(): argument ${i + 1} must be scene(chain, seconds).`);
    }
    const [body, duration, options] = sceneNode.args;
    if (!isFxChain(body)) throw new Error(`scene ${i + 1}: the first argument must be a chain, e.g. scene(osc(10), 4 * m.cycle).`);
    if (isArrangedChain(body)) throw new Error(`scene ${i + 1}: stitch() cannot be nested inside a scene (yet).`);
    if (duration === undefined) throw new Error(`scene ${i + 1}: give it a duration in seconds, e.g. scene(chain, 8 * m.cycle).`);
    let fadeIn: FxArg | undefined;
    let fadeOut: FxArg | undefined;
    if (options !== undefined) {
      const entries = optionEntries(options);
      if (!entries) throw new Error(`scene ${i + 1}: the third argument is { fadeIn, fadeOut }.`);
      for (const key of Object.keys(entries)) {
        if (!SCENE_OPTION_KEYS.has(key)) throw new Error(`scene ${i + 1}: unknown option "${key}" (fadeIn, fadeOut).`);
      }
      fadeIn = entries.fadeIn;
      fadeOut = entries.fadeOut;
    }
    const fin = readFade(fadeIn, 'fadeIn', i + 1);
    const fout = readFade(fadeOut, 'fadeOut', i + 1);
    // the scene where the stitch is, then what is chained after the stitch, then the scene's fades
    const node = mapStitched(chain.node, (tail) => {
      let scene = spliceRoot(tail, body.node);
      if (fin.seconds !== undefined) scene = withFade(scene, fin.color, 'sceneFadeIn');
      if (fout.seconds !== undefined) scene = withFade(scene, fout.color, 'sceneFadeOut');
      return scene;
    });
    return {
      live: compileScene(createChain(node)),
      duration: toSeconds(duration, 'duration', 0),
      fadeIn: toSeconds(fin.seconds, 'fadeIn', 0),
      fadeOut: toSeconds(fout.seconds, 'fadeOut', 0),
    };
  });

  return {
    scenes,
    locate(songSeconds, ctx) {
      const durations = scenes.map((s) => Math.max(0, s.duration(ctx)));
      const total = durations.reduce((a, b) => a + b, 0);
      if (!(total > 0)) {
        return { index: 0, sceneTime: Math.max(0, songSeconds), sceneProgress: 0, sceneFadeIn: 1, sceneFadeOut: 1, sceneDuration: 0, loop: 0 };
      }
      const t = Math.max(0, songSeconds);
      const loop = Math.floor(t / total);
      let local = t - loop * total;
      let index = 0;
      while (index < scenes.length - 1 && local >= durations[index]) {
        local -= durations[index];
        index++;
      }
      const dur = durations[index];
      const fi = Math.max(0, scenes[index].fadeIn(ctx));
      const fo = Math.max(0, scenes[index].fadeOut(ctx));
      return {
        index,
        sceneTime: local,
        sceneProgress: dur > 0 ? Math.min(1, local / dur) : 0,
        sceneFadeIn: fi > 0 ? smooth(local / fi) : 1,
        sceneFadeOut: fo > 0 ? smooth((dur - local) / fo) : 1,
        sceneDuration: dur,
        loop,
      };
    },
  };
}

/** Error for `stitch` anywhere but the start of a chain, and for `scene` anywhere but in a stitch. */
export function misplacedArrangeError(primitive: string, depth: number): Error | null {
  if (primitive === 'stitch') {
    return new Error(
      `stitch() starts a chain, it does not follow another step (step ${depth}): stitch(scene(a, 4 * m.cycle), scene(b, 4 * m.cycle)).bloom().out().`,
    );
  }
  if (primitive === 'scene') {
    return new Error(`scene() only goes inside stitch(...) (step ${depth}).`);
  }
  return null;
}
