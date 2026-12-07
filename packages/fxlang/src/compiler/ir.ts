import type { FxParamType, FxParamValue } from '../types';

export interface FxParamRef {
  readonly __fxParam: true;
  readonly name: string;
  readonly default: FxParamValue;
  readonly type?: FxParamType;
}

/** Per-frame evaluation context passed to dynamic function arguments like `.rotate(({ time }) => time)`. */
export interface FxEvalContext {
  time: number;
  [key: string]: number;
}

export type FxDynamicFn = (ctx: FxEvalContext) => FxParamValue;
export type FxParamInput = FxParamValue | FxParamRef | FxDynamicFn;
export type FxArg = FxParamInput | FxChain;

export interface FxNode {
  readonly primitive: string;
  readonly upstream: FxNode | null;
  readonly args: readonly FxArg[];
}

export function isFxParamRef(v: unknown): v is FxParamRef {
  return Boolean(v && typeof v === 'object' && (v as FxParamRef).__fxParam === true);
}

export function isFxChain(v: unknown): v is FxChain {
  return Boolean(v && typeof v === 'object' && (v as FxChain).__fxChain === true);
}

export function isFxDynamicFn(v: unknown): v is FxDynamicFn {
  return typeof v === 'function';
}

/**
 * Declare a named runtime uniform parameter inside a chain expression.
 * Example: `fx.src().kaleid(fxParam('sides', 6), fxParam('strength', 1.0))` -> uniforms `p_sides`, `p_strength`.
 */
export function fxParam(name: string, defaultValue: FxParamValue, type?: FxParamType): FxParamRef {
  const clean = name.trim().replace(/^p_/, '');
  if (!clean || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(clean)) {
    throw new Error(`Invalid fxParam name "${name}". Use an identifier like "sides" or "wobble".`);
  }
  return {
    __fxParam: true,
    name: `p_${clean}`,
    default: Array.isArray(defaultValue) ? [...defaultValue] : defaultValue,
    type,
  };
}

/**
 * Immutable fluent chain wrapper around an `FxNode` IR tree.
 * Built-in methods are typed explicitly; any additional registered primitive is also callable via Proxy.
 */
export interface FxChain {
  readonly __fxChain: true;
  readonly node: FxNode;
  kaleid(sides?: FxParamInput, strength?: FxParamInput, center?: FxParamInput): FxChain;
  scale(amount?: FxParamInput, center?: FxParamInput): FxChain;
  rotate(angle?: FxParamInput, speed?: FxParamInput, center?: FxParamInput): FxChain;
  waveWarp(amount?: FxParamInput, freqX?: FxParamInput, freqY?: FxParamInput, speed?: FxParamInput): FxChain;
  domainWarp(amount?: FxParamInput, scale?: FxParamInput, speed?: FxParamInput): FxChain;
  hue(amount?: FxParamInput): FxChain;
  color(r?: FxParamInput, g?: FxParamInput, b?: FxParamInput, a?: FxParamInput): FxChain;
  scanlines(amount?: FxParamInput, density?: FxParamInput, speed?: FxParamInput): FxChain;
  cosinePalette(amount?: FxParamInput, shift?: FxParamInput, freq?: FxParamInput): FxChain;
  filmGrain(amount?: FxParamInput, speed?: FxParamInput): FxChain;
  acesTonemap(exposure?: FxParamInput): FxChain;
  blend(other: FxChain, amount?: FxParamInput): FxChain;
  add(other: FxChain, amount?: FxParamInput): FxChain;
  mask(other: FxChain): FxChain;
  tintedEcho(echo: FxChain, amount?: FxParamInput, tint?: FxParamInput): FxChain;
  modulateRotate(other: FxChain, multiple?: FxParamInput, offset?: FxParamInput): FxChain;
  chromaShift(amount?: FxParamInput, center?: FxParamInput): FxChain;
  pixelOutline(pixelSize?: FxParamInput, outlineColor?: FxParamInput): FxChain;
  bloom(threshold?: FxParamInput, intensity?: FxParamInput, radius?: FxParamInput): FxChain;
  feedback(decay?: FxParamInput, zoom?: FxParamInput, hueShift?: FxParamInput): FxChain;
  /** Terminal Hydra-style sugar: passes this chain to an optional output sink, or returns this chain. */
  out<T = FxChain>(sink?: (chain: FxChain) => T): T;
  [primitive: string]: unknown;
}

export function createChain(node: FxNode): FxChain {
  const target = {
    __fxChain: true as const,
    node,
    out<T = FxChain>(sink?: (chain: FxChain) => T): T {
      return sink ? sink(proxy) : (proxy as unknown as T);
    },
  };
  const proxy: FxChain = new Proxy(target, {
    get(obj, prop, receiver) {
      if (prop in obj || typeof prop === 'symbol') {
        return Reflect.get(obj, prop, receiver);
      }
      const primitive = String(prop);
      return (...args: FxArg[]) => createChain({ primitive, upstream: obj.node, args });
    },
  }) as unknown as FxChain;
  return proxy;
}

export interface FxBuilderBuiltins {
  src(): FxChain;
  osc(freq?: FxParamInput, sync?: FxParamInput, offset?: FxParamInput): FxChain;
  shape(sides?: FxParamInput, radius?: FxParamInput, smoothing?: FxParamInput): FxChain;
  donut(speed?: FxParamInput, twist?: FxParamInput, wave?: FxParamInput, acidFreq?: FxParamInput): FxChain;
  timeTravel(speed?: FxParamInput, twist?: FxParamInput, wave?: FxParamInput, acidFreq?: FxParamInput): FxChain;
  summertime(speed?: FxParamInput, altitude?: FxParamInput, fogDensity?: FxParamInput): FxChain;
  loveExposure(scale?: FxParamInput, speed?: FxParamInput, pulseAmp?: FxParamInput): FxChain;
}

export type FxBuilder = FxBuilderBuiltins & Record<string, (...args: FxArg[]) => FxChain>;

/** Entry namespace for authoring composable effect chains: `fx.osc(13, 0, 1).kaleid().out()`. */
export const fx: FxBuilder = new Proxy({} as FxBuilder, {
  get(_target, prop) {
    if (typeof prop === 'symbol') return undefined;
    const primitive = String(prop);
    return (...args: FxArg[]) => createChain({ primitive, upstream: null, args });
  },
});
