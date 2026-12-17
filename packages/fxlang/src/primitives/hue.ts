import type { FxPrimitiveDef } from '../types';

/**
 * Clean-room MIT premultiplied-alpha-safe YIQ hue rotation (`amount` in turns, 1.0 = 360deg).
 * Shader compiled from `slang/hue.slang`.
 */
export const huePrimitive: FxPrimitiveDef = {
  name: 'hue',
  tier: 'pixel',
  category: 'color',
  params: [{ name: 'amount', type: 'f32', default: 0.0 }],
  provenance: 'original',
};
