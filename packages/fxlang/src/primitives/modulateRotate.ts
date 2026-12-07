import type { FxPrimitiveDef } from '../types';

/** Clean-room MIT luminance-driven UV rotation modulator (shader compiled from `slang/modulateRotate.slang`). */
export const modulateRotatePrimitive: FxPrimitiveDef = {
  name: 'modulateRotate',
  tier: 'pixel',
  category: 'combineCoord',
  chainArgs: ['other'],
  params: [
    { name: 'multiple', type: 'f32', default: 1.0 },
    { name: 'offset', type: 'f32', default: 0.0 },
  ],
  provenance: 'original',
};
