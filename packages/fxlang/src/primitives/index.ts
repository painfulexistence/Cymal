import type { FxPrimitiveDef } from '../types';
import { SLANG_PRIMITIVE_SHADERS } from './generated/slangShaders';
import { acesTonemapPrimitive } from './acesTonemap';
import { addPrimitive } from './add';
import { blendPrimitive } from './blend';
import { asciiPrimitive } from './ascii';
import { bloomPrimitive } from './bloom';
import { chromaShiftPrimitive } from './chromaShift';
import { colorPrimitive } from './color';
import { palettePrimitive, paletteSField2Primitive } from './palette';
import { contourPrimitive, contourSdf2Primitive } from './contour';
import { domainWarpPrimitive } from './domainWarp';
import { feedbackPrimitive } from './feedback';
import { gradientMapPrimitive } from './gradientMap';
import { filmGrainPrimitive } from './filmGrain';
import { huePrimitive } from './hue';
import { kaleidPrimitive } from './kaleid';
import { tilePrimitive } from './tile';
import { SDF_MORE_PRIMITIVES } from './sdfMore';
import { maskPrimitive } from './mask';
import { modulateRotatePrimitive } from './modulateRotate';
import { oscPrimitive } from './osc';
import { particlesPrimitive } from './particles';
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
  asciiPrimitive,
  blendPrimitive,
  bloomPrimitive,
  boxFrameSdfPrimitive,
  boxSdfPrimitive,
  chromaShiftPrimitive,
  circleSdfPrimitive,
  colorPrimitive,
  palettePrimitive,
  paletteSField2Primitive,
  contourPrimitive,
  contourSdf2Primitive,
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
  tilePrimitive,
  lambertPrimitive,
  marchPrimitive,
  maskPrimitive,
  modulateRotatePrimitive,
  normalColorPrimitive,
  octahedronSdfPrimitive,
  cylinderSdfPrimitive,
  oscPrimitive,
  particlesPrimitive,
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

const BUILTIN_PRIMITIVES_BASE: readonly FxPrimitiveDef[] = [
  srcPrimitive,
  oscPrimitive,
  particlesPrimitive,
  shapePrimitive,
  kaleidPrimitive,
  tilePrimitive,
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
  contourPrimitive,
  contourSdf2Primitive,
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
  asciiPrimitive,
  bloomPrimitive,
  feedbackPrimitive,
  gradientMapPrimitive,
  ...SCENE2D_PRIMITIVES,
  ...SCENE3D_PRIMITIVES,
  ...SCENE3D_FIELD_PRIMITIVES,
  ...SDF_MORE_PRIMITIVES,
].map(withSlangDualBackend);

/**
 * A 2D coordinate op (`rotate`, `scale`, `translate`, `tile`, `kaleid`, `waveWarp`, `domainWarp`) only
 * moves the point a chain is read at, so it applies to scalar fields and 2D SDFs as well as colour:
 * `circleSdf(0.2).translate(0.5, 0).rotate(0, 0.3)`, `fbm().rotate(0.4).palette()`. Registered once
 * per domain; the shader function is shared. Scaling a 2D SDF scales its distances too (`.scale(2)`
 * halves the shape and its edge width).
 */
const UV_COORD_DOMAINS = ['SField2D', 'Sdf2D'] as const;
const UV_COORD_VARIANTS: FxPrimitiveDef[] = BUILTIN_PRIMITIVES_BASE.filter(
  (d) => d.category === 'coord' && d.inputDomain === undefined,
).flatMap((d) => UV_COORD_DOMAINS.map((domain) => ({ ...d, inputDomain: domain, outputDomain: domain })));

export const BUILTIN_PRIMITIVES: readonly FxPrimitiveDef[] = [...BUILTIN_PRIMITIVES_BASE, ...UV_COORD_VARIANTS];

/**
 * Register all built-in clean-room primitives onto a registry of your own. The default `FxRegistry`
 * already holds them.
 */
export function registerBuiltinPrimitives(registry: { registerAll(defs: readonly FxPrimitiveDef[]): void }): void {
  registry.registerAll(BUILTIN_PRIMITIVES);
}
