import type { FxPrimitiveDef } from '../types';
import { SLANG_PRIMITIVE_SHADERS } from './generated/slangShaders';
import { acesTonemapPrimitive } from './acesTonemap';
import { addPrimitive } from './add';
import { blendPrimitive } from './blend';
import { bloomPrimitive } from './bloom';
import { chromaShiftPrimitive } from './chromaShift';
import { colorPrimitive } from './color';
import { cosinePalettePrimitive } from './cosinePalette';
import { domainWarpPrimitive } from './domainWarp';
import { donutPrimitive } from './donut';
import { feedbackPrimitive } from './feedback';
import { filmGrainPrimitive } from './filmGrain';
import { huePrimitive } from './hue';
import { kaleidPrimitive } from './kaleid';
import { loveExposurePrimitive } from './loveExposure';
import { maskPrimitive } from './mask';
import { modulateRotatePrimitive } from './modulateRotate';
import { oscPrimitive } from './osc';
import { pixelOutlinePrimitive } from './pixelOutline';
import { rotatePrimitive } from './rotate';
import { scalePrimitive } from './scale';
import { scanlinesPrimitive } from './scanlines';
import { shapePrimitive } from './shape';
import { srcPrimitive } from './src';
import { summertimePrimitive } from './summertime';
import { timeTravelPrimitive } from './timeTravel';
import { tintedEchoPrimitive } from './tintedEcho';
import { waveWarpPrimitive } from './waveWarp';

export {
  acesTonemapPrimitive,
  addPrimitive,
  blendPrimitive,
  bloomPrimitive,
  chromaShiftPrimitive,
  colorPrimitive,
  cosinePalettePrimitive,
  domainWarpPrimitive,
  donutPrimitive,
  feedbackPrimitive,
  filmGrainPrimitive,
  huePrimitive,
  kaleidPrimitive,
  loveExposurePrimitive,
  maskPrimitive,
  modulateRotatePrimitive,
  oscPrimitive,
  pixelOutlinePrimitive,
  rotatePrimitive,
  scalePrimitive,
  scanlinesPrimitive,
  shapePrimitive,
  srcPrimitive,
  summertimePrimitive,
  timeTravelPrimitive,
  tintedEchoPrimitive,
  waveWarpPrimitive,
};

function withSlangDualBackend(def: FxPrimitiveDef): FxPrimitiveDef {
  const compiled = SLANG_PRIMITIVE_SHADERS[def.name];
  if (!compiled) return def;
  return {
    ...def,
    glsl: compiled.glsl,
    wgsl: compiled.wgsl,
  };
}

export const BUILTIN_PRIMITIVES: readonly FxPrimitiveDef[] = [
  srcPrimitive,
  oscPrimitive,
  shapePrimitive,
  donutPrimitive,
  timeTravelPrimitive,
  summertimePrimitive,
  loveExposurePrimitive,
  kaleidPrimitive,
  scalePrimitive,
  rotatePrimitive,
  waveWarpPrimitive,
  domainWarpPrimitive,
  huePrimitive,
  colorPrimitive,
  scanlinesPrimitive,
  cosinePalettePrimitive,
  filmGrainPrimitive,
  acesTonemapPrimitive,
  blendPrimitive,
  addPrimitive,
  maskPrimitive,
  tintedEchoPrimitive,
  modulateRotatePrimitive,
  chromaShiftPrimitive,
  pixelOutlinePrimitive,
  bloomPrimitive,
  feedbackPrimitive,
].map(withSlangDualBackend);

/** Register all built-in clean-room primitives onto any compatible registry (e.g. `FxRegistry`). */
export function registerBuiltinPrimitives(registry: { registerAll(defs: readonly FxPrimitiveDef[]): void }): void {
  registry.registerAll(BUILTIN_PRIMITIVES);
}
