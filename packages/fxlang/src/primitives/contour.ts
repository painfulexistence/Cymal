import type { FxPrimitiveDef } from '../types';

/**
 * Contour lines of a scalar field (SField2D -> Color2D), like an engraving or a topographic map:
 * `bands` levels across 0..1, each a line `width` wide (a fraction of one band, up to 0.5), drawn in
 * `ink` over `paper`; `offset` shifts the levels (animate it to make the lines flow).
 * Logic in `slang/contour.slang`.
 * Provenance: original.
 */
export const contourPrimitive: FxPrimitiveDef = {
  name: 'contour',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'SField2D',
  outputDomain: 'V4Field2D',
  params: [
    { name: 'bands', type: 'f32', default: 12.0 },
    { name: 'width', type: 'f32', default: 0.12 },
    { name: 'ink', type: 'vec4', default: [0.1, 0.2, 0.45, 1.0] },
    { name: 'paper', type: 'vec4', default: [0.94, 0.95, 0.97, 1.0] },
    { name: 'offset', type: 'f32', default: 0.0 },
  ],
  glsl: '',
  provenance: 'original',
};

/**
 * `contour` on a 2D shape (Sdf2D -> Color2D): lines at equal distances from the shape, inside and
 * out, like rings in wood or a map's coastline. `bands` is lines per unit of distance.
 * Same logic as on a scalar field (`slang/contour.slang`).
 * Provenance: original.
 */
export const contourSdf2Primitive: FxPrimitiveDef = {
  ...contourPrimitive,
  slangName: 'contour',
  inputDomain: 'Sdf2D',
  params: contourPrimitive.params.map((p) => (p.name === 'bands' ? { ...p, default: 40.0 } : p)),
};
