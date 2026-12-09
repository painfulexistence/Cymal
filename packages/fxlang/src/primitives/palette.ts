import type { FxPrimitiveDef } from '../types';

/** Default coefficients: the textbook rainbow (a = b = 0.5, c = 1, d = 0, 1/3, 2/3). `.a` is unused. */
const PALETTE_PARAMS = [
  { name: 'a', type: 'vec4' as const, default: [0.5, 0.5, 0.5, 1.0] },
  { name: 'b', type: 'vec4' as const, default: [0.5, 0.5, 0.5, 1.0] },
  { name: 'c', type: 'vec4' as const, default: [1.0, 1.0, 1.0, 1.0] },
  { name: 'd', type: 'vec4' as const, default: [0.0, 0.33, 0.67, 1.0] },
];

/**
 * Cosine gradient `a + b * cos(2*pi*(c * t + d))` (per channel), with `t` = the input's luminance,
 * mixed over the input by `amount`. Logic in `slang/palette.slang`.
 * Provenance: original.
 */
export const palettePrimitive: FxPrimitiveDef = {
  name: 'palette',
  tier: 'pixel',
  category: 'color',
  params: [...PALETTE_PARAMS, { name: 'amount', type: 'f32', default: 1.0 }],
  glsl: '',
  provenance: 'original',
};

/**
 * `palette` on a scalar field (SField2D -> Color2D): `t` is the field value.
 * Logic in `slang/paletteScalar.slang`.
 * Provenance: original.
 */
export const paletteSField2Primitive: FxPrimitiveDef = {
  name: 'palette',
  slangName: 'paletteScalar',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'SField2D',
  outputDomain: 'V4Field2D',
  params: PALETTE_PARAMS,
  glsl: '',
  provenance: 'original',
};
