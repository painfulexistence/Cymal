import type { FxPrimitiveDef } from '../types';

/** Clean-room MIT per-channel RGBA tint multiplier (shader compiled from `slang/color.slang`). */
export const colorPrimitive: FxPrimitiveDef = {
  name: 'color',
  tier: 'pixel',
  category: 'color',
  params: [
    { name: 'r', type: 'f32', default: 1.0 },
    { name: 'g', type: 'f32', default: 1.0 },
    { name: 'b', type: 'f32', default: 1.0 },
    { name: 'a', type: 'f32', default: 1.0 },
  ],
  provenance: 'original',
};
