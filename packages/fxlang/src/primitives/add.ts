import type { FxPrimitiveDef } from '../types';

/** Clean-room MIT additive combine (shader compiled from `slang/add.slang`). */
export const addPrimitive: FxPrimitiveDef = {
  name: 'add',
  tier: 'pixel',
  category: 'combine',
  chainArgs: ['other'],
  params: [{ name: 'amount', type: 'f32', default: 1.0 }],
  provenance: 'original',
};
