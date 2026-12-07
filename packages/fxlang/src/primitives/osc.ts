import type { FxPrimitiveDef } from '../types';

/** Clean-room MIT RGB sine-wave oscillator source (shader compiled from `slang/osc.slang`). */
export const oscPrimitive: FxPrimitiveDef = {
  name: 'osc',
  tier: 'pixel',
  category: 'source',
  params: [
    { name: 'freq', type: 'f32', default: 60.0 },
    { name: 'sync', type: 'f32', default: 0.1 },
    { name: 'offset', type: 'f32', default: 0.0 },
  ],
  provenance: 'original',
};
