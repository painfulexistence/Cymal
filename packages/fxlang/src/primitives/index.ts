import type { FxPrimitiveDef } from '../types';
import { SLANG_PRIMITIVE_SHADERS } from './generated/slangShaders';
import { acesTonemapPrimitive } from './acesTonemap';
import { addPrimitive } from './add';
import { blendPrimitive } from './blend';
import { bloomPrimitive } from './bloom';
import { chromaShiftPrimitive } from './chromaShift';
import { colorPrimitive } from './color';
import { palettePrimitive, paletteSField2Primitive } from './palette';
import { domainWarpPrimitive } from './domainWarp';
import { feedbackPrimitive } from './feedback';
import { gradientMapPrimitive } from './gradientMap';
import { filmGrainPrimitive } from './filmGrain';
import { huePrimitive } from './hue';
import { kaleidPrimitive } from './kaleid';
import { maskPrimitive } from './mask';
import { modulateRotatePrimitive } from './modulateRotate';
import { oscPrimitive } from './osc';
import { pixelOutlinePrimitive } from './pixelOutline';
import { celShadePrimitive } from './celShade';
import { rotatePrimitive } from './rotate';
import { translate2Primitive } from './translate2';
import { scalePrimitive } from './scale';
import { scanlinesPrimitive } from './scanlines';
import { SCENE3D_FIELD_PRIMITIVES } from './scene3dFields';
import {
  boxSdfPrimitive,
  circleSdfPrimitive,
  fbmPrimitive,
  fillPrimitive,
  gradientPrimitive,
  heartbeatPrimitive,
  heightmapNormalPrimitive,
  lambertPrimitive,
  normalColorPrimitive,
  polygonSdfPrimitive,
  roundedBoxSdfPrimitive,
  SCENE2D_PRIMITIVES,
  shadePrimitive,
  smoothUnionSdf2Primitive,
  solidPrimitive,
  starSdfPrimitive,
  strokePrimitive,
  subtractSdf2Primitive,
  unionSdf2Primitive,
  vnoisePrimitive,
} from './scene2d';
import {
  boxFrameSdfPrimitive,
  heightMarchPrimitive,
  intersectSdf3Primitive,
  marchPrimitive,
  octahedronSdfPrimitive,
  cylinderSdfPrimitive,
  planeSdfPrimitive,
  repeatSdf3Primitive,
  rotateSdf3Primitive,
  SCENE3D_PRIMITIVES,
  scrollZSdf3Primitive,
  smoothUnionSdf3Primitive,
  sphereMarchPrimitive,
  sphereSdfPrimitive,
  subtractSdf3Primitive,
  torusSdfPrimitive,
  translateSdf3Primitive,
  twistSdf3Primitive,
  swirlSdf3Primitive,
  unionSdf3Primitive,
  waveYSdf3Primitive,
} from './scene3d';
import { shapePrimitive } from './shape';
import { srcPrimitive } from './src';
import { tintedEchoPrimitive } from './tintedEcho';
import { waveWarpPrimitive } from './waveWarp';

export {
  acesTonemapPrimitive,
  addPrimitive,
  blendPrimitive,
  bloomPrimitive,
  boxFrameSdfPrimitive,
  boxSdfPrimitive,
  chromaShiftPrimitive,
  circleSdfPrimitive,
  colorPrimitive,
  palettePrimitive,
  paletteSField2Primitive,
  domainWarpPrimitive,
  fbmPrimitive,
  feedbackPrimitive,
  fillPrimitive,
  filmGrainPrimitive,
  gradientPrimitive,
  heartbeatPrimitive,
  heightMarchPrimitive,
  heightmapNormalPrimitive,
  huePrimitive,
  intersectSdf3Primitive,
  kaleidPrimitive,
  lambertPrimitive,
  marchPrimitive,
  maskPrimitive,
  modulateRotatePrimitive,
  normalColorPrimitive,
  octahedronSdfPrimitive,
  cylinderSdfPrimitive,
  oscPrimitive,
  pixelOutlinePrimitive,
  celShadePrimitive,
  planeSdfPrimitive,
  polygonSdfPrimitive,
  repeatSdf3Primitive,
  rotatePrimitive,
  translate2Primitive,
  rotateSdf3Primitive,
  roundedBoxSdfPrimitive,
  scalePrimitive,
  scanlinesPrimitive,
  SCENE2D_PRIMITIVES,
  SCENE3D_PRIMITIVES,
  scrollZSdf3Primitive,
  shadePrimitive,
  shapePrimitive,
  smoothUnionSdf2Primitive,
  smoothUnionSdf3Primitive,
  solidPrimitive,
  sphereMarchPrimitive,
  sphereSdfPrimitive,
  srcPrimitive,
  starSdfPrimitive,
  strokePrimitive,
  subtractSdf2Primitive,
  subtractSdf3Primitive,
  tintedEchoPrimitive,
  torusSdfPrimitive,
  translateSdf3Primitive,
  twistSdf3Primitive,
  swirlSdf3Primitive,
  unionSdf2Primitive,
  unionSdf3Primitive,
  vnoisePrimitive,
  waveWarpPrimitive,
  waveYSdf3Primitive,
};

function withSlangDualBackend(def: FxPrimitiveDef): FxPrimitiveDef {
  if (def.wgsl || (def.fnName && !def.slangName)) return def;
  const key = def.slangName ?? def.name;
  const compiled = SLANG_PRIMITIVE_SHADERS[key];
  if (!compiled) return def;
  return {
    ...def,
    fnName: def.fnName ?? (def.slangName ? `fx_prim_${def.slangName}` : undefined),
    glsl: compiled.glsl,
    wgsl: compiled.wgsl,
  };
}

export * from './gradientMap';
export * from './scene3dFields';

export const BUILTIN_PRIMITIVES: readonly FxPrimitiveDef[] = [
  srcPrimitive,
  oscPrimitive,
  shapePrimitive,
  kaleidPrimitive,
  scalePrimitive,
  rotatePrimitive,
  translate2Primitive,
  waveWarpPrimitive,
  domainWarpPrimitive,
  huePrimitive,
  colorPrimitive,
  scanlinesPrimitive,
  palettePrimitive,
  paletteSField2Primitive,
  filmGrainPrimitive,
  acesTonemapPrimitive,
  blendPrimitive,
  addPrimitive,
  maskPrimitive,
  tintedEchoPrimitive,
  modulateRotatePrimitive,
  chromaShiftPrimitive,
  pixelOutlinePrimitive,
  celShadePrimitive,
  bloomPrimitive,
  feedbackPrimitive,
  gradientMapPrimitive,
  ...SCENE2D_PRIMITIVES,
  ...SCENE3D_PRIMITIVES,
  ...SCENE3D_FIELD_PRIMITIVES,
].map(withSlangDualBackend);

/** Register all built-in clean-room primitives onto any compatible registry (e.g. `FxRegistry`). */
export function registerBuiltinPrimitives(registry: { registerAll(defs: readonly FxPrimitiveDef[]): void }): void {
  registry.registerAll(BUILTIN_PRIMITIVES);
}
