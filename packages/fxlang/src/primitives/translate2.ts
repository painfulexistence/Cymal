import type { FxPrimitiveDef } from '../types';

/**
 * Clean-room MIT 2D translation of a colour field: `.translate(x, y)` after `.shade()` moves the
 * image by (x, y) in 2D SDF units (frame height = 2, +y up). Shares the `translate` name with
 * the 3D SDF / 3D field versions; the domain picks one. Shader source: slang/translate2.slang.
 */
export const translate2Primitive: FxPrimitiveDef = {
  name: 'translate',
  tier: 'pixel',
  category: 'coord',
  params: [
    { name: 'x', type: 'f32', default: 0.0 },
    { name: 'y', type: 'f32', default: 0.0 },
  ],
  slangName: 'translate2',
  provenance: 'original',
};
