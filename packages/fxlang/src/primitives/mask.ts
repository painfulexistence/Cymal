import type { FxPrimitiveDef } from '../types';

/** Clean-room MIT luminance mask combine (shader compiled from `slang/mask.slang`). */
export const maskPrimitive: FxPrimitiveDef = {
  name: 'mask',
  tier: 'pixel',
  category: 'combine',
  chainArgs: ['other'],
  params: [],
  provenance: 'original',
};
