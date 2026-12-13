import type { FxPrimitiveDef } from '../types';

/**
 * Repeats a 2D image in square cells `cellSize` screen heights across, centred on the screen centre:
 * what is drawn at the centre appears in every cell (rows of lanterns, a wallpaper, a grid of tiles).
 * The 2D counterpart of `.repeat()` on 3D shapes. Logic in `slang/tile.slang`.
 * Provenance: original.
 */
export const tilePrimitive: FxPrimitiveDef = {
  name: 'tile',
  tier: 'pixel',
  category: 'coord',
  params: [{ name: 'cellSize', type: 'f32', default: 0.4 }],
  glsl: '',
  provenance: 'original',
};
