import type { FxParamType, FxParamValue } from '../types';
import { emitOut, markVisual, toVisualArg } from './frame';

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

/** Named options object literal (`{ key: value, ... }`) passed to primitives like `.shade({ strokeWidth: 0.015 })`. */
export interface FxOptionsArg {
  readonly __fxOptions: true;
  readonly entries: Record<string, FxArg>;
}

/** A list holding a nested list (`[2, [1, 0.96, 0.9]]`): several arguments in one slot, e.g. a fade's seconds and colour. */
export interface FxTupleArg {
  readonly __fxTuple: true;
  readonly items: readonly FxArg[];
}

/**
 * A picture source a script brings along, Hydra's `s0`..`s3`: `s0.initImage(url)` or `s0.initVideo(url)`,
 * then `src(s0)`. The url is an address (`https://...`, or a path on the page's own site) or the file
 * itself as a `data:` URL. The other Hydra sources (camera, screen, stream) throw.
 */
export interface FxSourceRef {
  readonly __fxSource: string;
  /** The image's url, once `initImage` was called. */
  image?: string;
  /** The video's url, once `initVideo` was called. A source holds one or the other: the last given. */
  video?: string;
  initImage(url: string): void;
  initVideo(url: string): void;
}

export const FX_SOURCE_NAMES = ['s0', 's1', 's2', 's3'] as const;

const UNSUPPORTED_SOURCES = ['initCam', 'initScreen', 'initStream', 'init'] as const;

/** An address a page can load: `http(s)://...`, or a path with no scheme of its own. */
function isAddress(url: string): boolean {
  return /^https?:\/\//i.test(url) || !/^[a-z][a-z0-9+.-]*:/i.test(url);
}

function isMediaUrl(url: unknown, kind: 'image' | 'video'): url is string {
  if (typeof url !== 'string' || url.trim() === '') return false;
  return new RegExp(`^data:${kind}/[a-z0-9.+-]+;base64,`, 'i').test(url) || isAddress(url);
}

export function createFxSource(name: string): FxSourceRef {
  const source: FxSourceRef = {
    __fxSource: name,
    initImage(url: string) {
      if (!isMediaUrl(url, 'image')) {
        throw new Error(
          `${name}.initImage() takes an image's address ('https://...') or the image itself ('data:image/png;base64,...').`,
        );
      }
      source.image = url;
      source.video = undefined;
    },
    initVideo(url: string) {
      if (!isMediaUrl(url, 'video')) {
        throw new Error(
          `${name}.initVideo() takes a video's address ('https://.../clip.mp4') or the video itself ('data:video/mp4;base64,...').`,
        );
      }
      source.video = url;
      source.image = undefined;
    },
  };
  for (const method of UNSUPPORTED_SOURCES) {
    (source as unknown as Record<string, unknown>)[method] = () => {
      throw new Error(`${name}.${method}() is not supported; ${name}.initImage(url) and ${name}.initVideo(url) are.`);
    };
  }
  return source;
}

export function isFxSourceRef(v: unknown): v is FxSourceRef {
  return Boolean(v && typeof v === 'object' && typeof (v as FxSourceRef).__fxSource === 'string');
}

export type FxArg = FxParamInput | FxChain | FxOptionsArg | FxTupleArg | FxSourceRef | string;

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

export function isFxOptionsArg(v: unknown): v is FxOptionsArg {
  return Boolean(v && typeof v === 'object' && (v as FxOptionsArg).__fxOptions === true);
}

export function fxOptions(entries: Record<string, FxArg>): FxOptionsArg {
  return { __fxOptions: true, entries };
}

export function isFxTupleArg(v: unknown): v is FxTupleArg {
  return Boolean(v && typeof v === 'object' && (v as FxTupleArg).__fxTuple === true);
}

export function fxTuple(items: readonly FxArg[]): FxTupleArg {
  return { __fxTuple: true, items };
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
  scale(amount?: FxParamInput, xMult?: FxParamInput, yMult?: FxParamInput, offsetX?: FxParamInput, offsetY?: FxParamInput): FxChain;
  rotate(angle?: FxParamInput, speed?: FxParamInput, center?: FxParamInput): FxChain;
  waveWarp(amount?: FxParamInput, freqX?: FxParamInput, freqY?: FxParamInput, speed?: FxParamInput): FxChain;
  domainWarp(amount?: FxParamInput, scale?: FxParamInput, speed?: FxParamInput): FxChain;
  hue(amount?: FxParamInput): FxChain;
  gradientMap(lo?: FxParamInput, mid?: FxParamInput, hi?: FxParamInput, amount?: FxParamInput): FxChain;
  color(r?: FxParamInput, g?: FxParamInput, b?: FxParamInput, a?: FxParamInput): FxChain;
  scanlines(amount?: FxParamInput, density?: FxParamInput, speed?: FxParamInput): FxChain;
  /**
   * Cosine gradient `a + b * cos(2*pi*(c * t + d))` per channel (`[r, g, b, _]`). `Color2D`: `t` = luminance,
   * mixed in by `amount`. `SField2D`: `t` = the field value, giving a `Color2D` (`amount` ignored).
   */
  palette(a?: FxParamInput, b?: FxParamInput, c?: FxParamInput, d?: FxParamInput, amount?: FxParamInput): FxChain;
  filmGrain(amount?: FxParamInput, speed?: FxParamInput): FxChain;
  acesTonemap(exposure?: FxParamInput): FxChain;
  blend(other: FxChain, amount?: FxParamInput): FxChain;
  add(other: FxChain, amount?: FxParamInput): FxChain;
  /** `Color2D`: alpha mask by another chain. `SField3D`: fade density outside an `Sdf3D` (`softness`). */
  mask(other: FxChain, softness?: FxParamInput): FxChain;
  tintedEcho(echo: FxChain, amount?: FxParamInput, tint?: FxParamInput): FxChain;
  modulateRotate(other: FxChain, multiple?: FxParamInput, offset?: FxParamInput): FxChain;
  chromaShift(amount?: FxParamInput, center?: FxParamInput): FxChain;
  pixelOutline(pixelSize?: FxParamInput, outlineColor?: FxParamInput): FxChain;
  bloom(threshold?: FxParamInput, intensity?: FxParamInput, radius?: FxParamInput): FxChain;
  /**
   * Line-art ASCII: redraws outlines with stroke-drawn characters (Japanese AA style) and fills flat
   * areas with dots by `tone` (negative: by brightness, 0: off). `cell` is the character height in
   * pixels and `aspect` the cell's width / height; both must be constants. `paper` alpha below 1 lets
   * the image show through. `font: true` types it in the built-in font instead of
   * the stroke-drawn glyphs; a string names a font atlas the host supplies (`FxEffect.setTexture`).
   */
  ascii(
    cell?: number,
    threshold?: FxParamInput,
    lineWidth?: FxParamInput,
    ink?: FxParamInput,
    paper?: FxParamInput,
    tone?: FxParamInput,
    aspect?: number,
    stability?: FxParamInput,
    font?: boolean | string,
  ): FxChain;
  feedback(decay?: FxParamInput, zoom?: FxParamInput, hueShift?: FxParamInput): FxChain;
  // Phase 1 Scene & Renderer Bridge methods
  /** Brightness `gain + atan(sin(time * pi * rate) * 3) / pi * pulseAmp`, then `lift` toward white. */
  heartbeat(pulseAmp?: FxParamInput, rate?: FxParamInput, gain?: FxParamInput, lift?: FxParamInput): FxChain;
  heightmapNormal(eps?: FxParamInput, strength?: FxParamInput): FxChain;
  normalColor(swizzle?: 'xyz' | 'yzx' | 'zxy' | FxParamInput): FxChain;
  lambert(lightDir?: FxParamInput, tint?: FxParamInput): FxChain;
  union(other: FxChain): FxChain;
  subtract(other: FxChain): FxChain;
  smoothUnion(other: FxChain, k?: FxParamInput): FxChain;
  shade(
    optionsOrFill?:
      | FxParamInput
      | FxOptionsArg
      | {
          fill?: FxParamInput;
          stroke?: FxParamInput;
          strokeWidth?: FxParamInput;
          glow?: FxParamInput;
          smoothing?: FxParamInput;
        },
    stroke?: FxParamInput,
    strokeWidth?: FxParamInput,
    glow?: FxParamInput,
    smoothing?: FxParamInput,
  ): FxChain;
  fill(color?: FxParamInput, smoothing?: FxParamInput): FxChain;
  stroke(width?: FxParamInput, color?: FxParamInput, smoothing?: FxParamInput): FxChain;
  // Phase 2 Sdf3D & Raymarch Bridge methods
  translate(x?: FxParamInput, y?: FxParamInput, z?: FxParamInput): FxChain;
  scrollZ(speed?: FxParamInput): FxChain;
  repeat(cellSize?: FxParamInput): FxChain;
  /** `Sdf3D`: rotate about `axis` by `amount` radians per unit along it. */
  twist(amount?: FxParamInput, axis?: 'x' | 'y' | 'z' | FxParamInput): FxChain;
  /** `Sdf3D`: rotate x/y by `amount` radians per unit of distance from the origin (a radial twist). */
  swirl(amount?: FxParamInput): FxChain;
  waveY(freq?: FxParamInput, amp?: FxParamInput, phase?: FxParamInput): FxChain;
  intersect(other: FxChain): FxChain;
  sphereMarch(
    optionsOrMaxSteps?:
      | FxParamInput
      | FxOptionsArg
      | {
          maxSteps?: FxParamInput;
          maxDist?: FxParamInput;
          eps?: FxParamInput;
          fog?: FxParamInput;
          acidFreq?: FxParamInput;
          skyColor?: FxParamInput;
          stepScale?: FxParamInput;
          paletteA?: FxParamInput;
          paletteB?: FxParamInput;
          paletteC?: FxParamInput;
          paletteD?: FxParamInput;
          paletteGain?: FxParamInput;
          lightPos?: FxParamInput;
          lightColor?: FxParamInput;
          material0?: FxParamInput;
          material1?: FxParamInput;
          material2?: FxParamInput;
          ambient?: FxParamInput;
          depthShade?: FxParamInput;
        },
    maxDist?: FxParamInput,
    eps?: FxParamInput,
    fog?: FxParamInput,
    acidFreq?: FxParamInput,
    skyColor?: FxParamInput,
    stepScale?: FxParamInput,
  ): FxChain;
  march(
    optionsOrMaxSteps?:
      | FxParamInput
      | FxOptionsArg
      | {
          maxSteps?: FxParamInput;
          maxDist?: FxParamInput;
          eps?: FxParamInput;
          fog?: FxParamInput;
          acidFreq?: FxParamInput;
          skyColor?: FxParamInput;
          stepScale?: FxParamInput;
          paletteA?: FxParamInput;
          paletteB?: FxParamInput;
          paletteC?: FxParamInput;
          paletteD?: FxParamInput;
          paletteGain?: FxParamInput;
          lightPos?: FxParamInput;
          lightColor?: FxParamInput;
          material0?: FxParamInput;
          material1?: FxParamInput;
          material2?: FxParamInput;
          ambient?: FxParamInput;
          depthShade?: FxParamInput;
        },
    maxDist?: FxParamInput,
    eps?: FxParamInput,
    fog?: FxParamInput,
    acidFreq?: FxParamInput,
    skyColor?: FxParamInput,
    stepScale?: FxParamInput,
  ): FxChain;
  heightMarch(
    optionsOrMaxSteps?:
      | FxParamInput
      | FxOptionsArg
      | {
          maxSteps?: FxParamInput;
          maxDist?: FxParamInput;
          stepScale?: FxParamInput;
          speed?: FxParamInput;
          altitude?: FxParamInput;
          fog?: FxParamInput;
          heightScale?: FxParamInput;
          bobAmp?: FxParamInput;
          bobRate?: FxParamInput;
          skySpeed?: FxParamInput;
          paletteA?: FxParamInput;
          paletteB?: FxParamInput;
          paletteC?: FxParamInput;
          paletteD?: FxParamInput;
          paletteGain?: FxParamInput;
          groundColor?: FxParamInput;
          lightColor?: FxParamInput;
          rim?: FxParamInput;
        },
    maxDist?: FxParamInput,
    stepScale?: FxParamInput,
    speed?: FxParamInput,
    altitude?: FxParamInput,
    fog?: FxParamInput,
    heightScale?: FxParamInput,
  ): FxChain;
  // Phase 3 field methods (3D fields, flow-field warps, volumetric bridge)
  /** Offset the lookup coordinate by a vector field: `curl2`/`flow2` on 2D hosts, `curl3`/`flow3` on 3D hosts. */
  warp(field: FxChain, amount?: FxParamInput): FxChain;
  /** `Sdf3D`: add `(field - 0.5) * amount` from an `SField3D` to the distance (lower `.march({ stepScale })` to match). */
  displace(field: FxChain, amount?: FxParamInput): FxChain;
  /** `SField3D`: move the field with a constant velocity (units per second). */
  scroll(x?: FxParamInput, y?: FxParamInput, z?: FxParamInput): FxChain;
  /** `SField3D`: `smoothstep(lo, hi, v)` contrast curve for densities. */
  remap(lo?: FxParamInput, hi?: FxParamInput): FxChain;
  /** `SField3D -> V4Field3D`: colour ramp, density kept as alpha. */
  colorize(lo?: FxParamInput, hi?: FxParamInput): FxChain;
  volumeMarch(
    optionsOrSteps?:
      | FxParamInput
      | FxOptionsArg
      | {
          steps?: FxParamInput;
          lightSteps?: FxParamInput;
          density?: FxParamInput;
          bounds?: FxParamInput;
          cameraDist?: FxParamInput;
          orbit?: FxParamInput;
          ambient?: FxParamInput;
          lightDir?: FxParamInput;
          albedo?: FxParamInput;
          skyColor?: FxParamInput;
        },
    lightSteps?: FxParamInput,
    density?: FxParamInput,
    bounds?: FxParamInput,
    cameraDist?: FxParamInput,
    orbit?: FxParamInput,
    ambient?: FxParamInput,
    lightDir?: FxParamInput,
    albedo?: FxParamInput,
    skyColor?: FxParamInput,
  ): FxChain;
  /** Terminal Hydra-style sugar: passes this chain to `sink`, or else makes it the visual of the script being run; returns the chain. */
  out<T = FxChain>(sink?: (chain: FxChain) => T): T;
  [primitive: string]: unknown;
}

export function createChain(node: FxNode): FxChain {
  const target = {
    __fxChain: true as const,
    node,
    out<T = FxChain>(sink?: (chain: FxChain) => T): T {
      if (sink) return sink(proxy);
      emitOut(proxy);
      return proxy as unknown as T;
    },
  };
  const proxy: FxChain = new Proxy(target, {
    get(obj, prop, receiver) {
      if (prop in obj || typeof prop === 'symbol') {
        return Reflect.get(obj, prop, receiver);
      }
      const primitive = String(prop);
      return markVisual((...args: FxArg[]) =>
        createChain({ primitive, upstream: obj.node, args: args.map(toVisualArg) as FxArg[] }),
      );
    },
  }) as unknown as FxChain;
  return proxy;
}

export interface FxBuilderBuiltins {
  /**
   * The stage picture, or with a source (`s0` after `s0.initImage(...)` or `s0.initVideo(...)`) that
   * picture: whole, in its own proportions and centred ('contain', the default), filling the frame
   * ('cover'), or stretched over it ('stretch'). Around the picture there is nothing.
   */
  src(source?: FxSourceRef, fit?: 'contain' | 'cover' | 'stretch'): FxChain;
  osc(freq?: FxParamInput, sync?: FxParamInput, offset?: FxParamInput): FxChain;
  shape(sides?: FxParamInput, radius?: FxParamInput, smoothing?: FxParamInput): FxChain;
  // Phase 1 Scene & Renderer Bridge sources
  solid(r?: FxParamInput, g?: FxParamInput, b?: FxParamInput, a?: FxParamInput): FxChain;
  gradient(speed?: FxParamInput): FxChain;
  vnoise(scale?: FxParamInput, speed?: FxParamInput): FxChain;
  fbm(
    octaves?: FxParamInput,
    gain?: FxParamInput,
    lacunarity?: FxParamInput,
    scale?: FxParamInput,
    speed?: FxParamInput,
  ): FxChain;
  circleSdf(radius?: FxParamInput): FxChain;
  boxSdf(w?: FxParamInput, h?: FxParamInput): FxChain;
  roundedBoxSdf(w?: FxParamInput, h?: FxParamInput, r?: FxParamInput): FxChain;
  polygonSdf(sides?: FxParamInput, radius?: FxParamInput): FxChain;
  starSdf(points?: FxParamInput, outerR?: FxParamInput, innerR?: FxParamInput): FxChain;
  // Phase 2 Sdf3D sources
  torusSdf(majorR?: FxParamInput, minorR?: FxParamInput, matId?: FxParamInput): FxChain;
  boxFrameSdf(size?: FxParamInput, thickness?: FxParamInput, matId?: FxParamInput): FxChain;
  sphereSdf(radius?: FxParamInput, matId?: FxParamInput): FxChain;
  octahedronSdf(size?: FxParamInput, matId?: FxParamInput): FxChain;
  planeSdf(offsetY?: FxParamInput, matId?: FxParamInput): FxChain;
  // Phase 3 field sources
  vnoise3(scale?: FxParamInput, speed?: FxParamInput): FxChain;
  worley3(scale?: FxParamInput, speed?: FxParamInput, jitter?: FxParamInput): FxChain;
  fbm3(
    octaves?: FxParamInput,
    gain?: FxParamInput,
    lacunarity?: FxParamInput,
    scale?: FxParamInput,
    speed?: FxParamInput,
  ): FxChain;
  curl2(scale?: FxParamInput, speed?: FxParamInput): FxChain;
  flow2(scale?: FxParamInput, speed?: FxParamInput): FxChain;
  curl3(scale?: FxParamInput, speed?: FxParamInput): FxChain;
  flow3(scale?: FxParamInput, speed?: FxParamInput): FxChain;
  // `stitch(scene(a, 8 * m.cycle), scene(b, 4 * m.cycle, { fadeIn: 2 })).bloom().out()`
  /**
   * One section of a `stitch()`: `chain` for `duration` seconds. `fadeIn` / `fadeOut` are seconds
   * (from / to black) or `[seconds, [r, g, b, a?]]` for a colour.
   */
  scene(
    chain: FxChain,
    duration: FxParamInput,
    options?: FxOptionsArg | { fadeIn?: FxSceneFade; fadeOut?: FxSceneFade },
  ): FxChain;
  /** Play scenes in order by song time (looping); anything chained after applies to every scene. */
  stitch(...scenes: FxChain[]): FxChain;
}

/** A scene fade: seconds, or seconds and a colour. */
export type FxSceneFade = FxParamInput | [FxParamInput, readonly number[]];

export type FxBuilder = FxBuilderBuiltins & Record<string, (...args: FxArg[]) => FxChain>;

/** Entry namespace for authoring composable effect chains: `fx.osc(13, 0, 1).kaleid().out()`. */
export const fx: FxBuilder = new Proxy({} as FxBuilder, {
  get(_target, prop) {
    if (typeof prop === 'symbol') return undefined;
    const primitive = String(prop);
    return markVisual((...args: FxArg[]) =>
      createChain({ primitive, upstream: null, args: args.map(toVisualArg) as FxArg[] }),
    );
  },
});
