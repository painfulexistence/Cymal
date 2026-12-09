import type { FxParamValue } from '../types';
import {
  createChain,
  isFxChain,
  isFxDynamicFn,
  isFxOptionsArg,
  type FxArg,
  type FxChain,
  type FxEvalContext,
  type FxNode,
} from './ir';

/**
 * `arrange(scene(chain, duration, { fadeIn, fadeOut }), ...).<shared tail>.out()`
 *
 * Each scene compiles to its own pass list: the scene's chain followed by the shared tail. A runtime
 * (`FxScenePlayer` in `@cymal/pixi-effect`) picks the active one by song time and passes
 * `sceneTime` / `sceneProgress` / `sceneFade` into the bindings. Durations and fades are seconds, read
 * against the frame context each time, so `8 * cycle` follows the song's cycle length.
 */

/** Values every scene's bindings can read on top of the host's context. */
export interface FxScenePosition {
  /** Index of the active scene. */
  index: number;
  /** Seconds since the active scene began. */
  sceneTime: number;
  /** 0..1 through the active scene. */
  sceneProgress: number;
  /** 0..1 fade envelope from the scene's `fadeIn` / `fadeOut` (1 when none). */
  sceneFade: number;
  /** Length of the active scene in seconds. */
  sceneDuration: number;
  /** How many times the arrangement has looped. */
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

/** True when the chain starts with `arrange(...)`. */
export function isArrangedChain(chain: FxChain): boolean {
  return rootOf(chain.node).primitive === 'arrange';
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
  throw new Error(`scene(): ${what} must be a number of seconds or an expression (e.g. 8 * cycle).`);
}

/** Replace the `arrange(...)` root of `node` with `replacement`, keeping everything chained after it. */
function spliceRoot(node: FxNode, replacement: FxNode): FxNode {
  if (node.upstream === null) return replacement;
  return { primitive: node.primitive, upstream: spliceRoot(node.upstream, replacement), args: node.args };
}

/** `1 - sceneFade` as a blend to black, appended only to scenes that fade. */
function withFade(node: FxNode): FxNode {
  const black = createChain({ primitive: 'solid', upstream: null, args: [0, 0, 0, 1] });
  return { primitive: 'blend', upstream: node, args: [black, (ctx: FxEvalContext) => 1 - (ctx.sceneFade ?? 1)] };
}

export function compileArrangement<TLive>(chain: FxChain, compileScene: (chain: FxChain) => TLive): FxArrangement<TLive> {
  const root = rootOf(chain.node);
  if (root.args.length === 0) throw new Error('arrange() needs at least one scene(chain, seconds).');

  const scenes = root.args.map((arg, i): FxSceneLive<TLive> => {
    const sceneNode = isFxChain(arg) ? arg.node : null;
    if (!sceneNode || sceneNode.primitive !== 'scene' || sceneNode.upstream !== null) {
      throw new Error(`arrange(): argument ${i + 1} must be scene(chain, seconds).`);
    }
    const [body, duration, options] = sceneNode.args;
    if (!isFxChain(body)) throw new Error(`scene ${i + 1}: the first argument must be a chain, e.g. scene(osc(10), 4 * cycle).`);
    if (isArrangedChain(body)) throw new Error(`scene ${i + 1}: arrange() cannot be nested inside a scene (yet).`);
    if (duration === undefined) throw new Error(`scene ${i + 1}: give it a duration in seconds, e.g. scene(chain, 8 * cycle).`);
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
    let node = spliceRoot(chain.node, body.node);
    if (fadeIn !== undefined || fadeOut !== undefined) node = withFade(node);
    return {
      live: compileScene(createChain(node)),
      duration: toSeconds(duration, 'duration', 0),
      fadeIn: toSeconds(fadeIn, 'fadeIn', 0),
      fadeOut: toSeconds(fadeOut, 'fadeOut', 0),
    };
  });

  return {
    scenes,
    locate(songSeconds, ctx) {
      const durations = scenes.map((s) => Math.max(0, s.duration(ctx)));
      const total = durations.reduce((a, b) => a + b, 0);
      if (!(total > 0)) {
        return { index: 0, sceneTime: Math.max(0, songSeconds), sceneProgress: 0, sceneFade: 1, sceneDuration: 0, loop: 0 };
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
      let fade = Math.min(1, fi > 0 ? local / fi : 1, fo > 0 ? (dur - local) / fo : 1);
      fade = Math.max(0, fade);
      return {
        index,
        sceneTime: local,
        sceneProgress: dur > 0 ? Math.min(1, local / dur) : 0,
        sceneFade: fade * fade * (3 - 2 * fade),
        sceneDuration: dur,
        loop,
      };
    },
  };
}

/** Error for `scene` / `arrange` anywhere but the head of the outermost chain. */
export function misplacedArrangeError(primitive: string, depth: number): Error | null {
  if (primitive === 'arrange') {
    return new Error(
      `arrange() must start the outermost chain (step ${depth}): arrange(scene(a, 4 * cycle), scene(b, 4 * cycle)).bloom().out().`,
    );
  }
  if (primitive === 'scene') {
    return new Error(`scene() only goes inside arrange(...) (step ${depth}).`);
  }
  return null;
}
