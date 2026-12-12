import type { FxPrimitiveDef } from '../types';

/**
 * Clean-room MIT coordinate zoom with Hydra's signature `scale(amount, xMult, yMult, offsetX, offsetY)`:
 * `amount > 1` zooms in, `< 1` zooms out, about (offsetX, offsetY) in uv.
 */
export const scalePrimitive: FxPrimitiveDef = {
  name: 'scale',
  tier: 'pixel',
  category: 'coord',
  params: [
    { name: 'amount', type: 'f32', default: 1.0 },
    { name: 'xMult', type: 'f32', default: 1.0 },
    { name: 'yMult', type: 'f32', default: 1.0 },
    { name: 'offsetX', type: 'f32', default: 0.5 },
    { name: 'offsetY', type: 'f32', default: 0.5 },
  ],
  // Shader source: slang/scale.slang
  provenance: 'original',
};
