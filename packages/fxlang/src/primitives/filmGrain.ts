import type { FxPrimitiveDef } from '../types';

/**
 * Animated organic film grain overlay (shader compiled from `slang/filmGrain.slang`).
 * Provenance: original.
 */
export const filmGrainPrimitive: FxPrimitiveDef = {
  name: 'filmGrain',
  tier: 'pixel',
  category: 'color',
  params: [
    { name: 'amount', type: 'f32', default: 0.06 },
    { name: 'speed', type: 'f32', default: 24.0 },
  ],
  provenance: 'original',
};
