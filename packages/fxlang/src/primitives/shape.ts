import type { FxPrimitiveDef } from '../types';

/** Clean-room MIT centered regular n-gon SDF source (shader compiled from `slang/shape.slang`). */
export const shapePrimitive: FxPrimitiveDef = {
  name: 'shape',
  tier: 'pixel',
  category: 'source',
  params: [
    { name: 'sides', type: 'f32', default: 3.0 },
    { name: 'radius', type: 'f32', default: 0.3 },
    { name: 'smoothing', type: 'f32', default: 0.01 },
  ],
  provenance: 'original',
};
