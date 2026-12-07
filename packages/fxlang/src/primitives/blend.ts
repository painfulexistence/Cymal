import type { FxPrimitiveDef } from '../types';

/**
 * Linear blend between two chains: `mix(a, b, amount)`.
 * Provenance: original.
 */
export const blendPrimitive: FxPrimitiveDef = {
  name: 'blend',
  tier: 'pixel',
  category: 'combine',
  chainArgs: ['other'],
  params: [{ name: 'amount', type: 'f32', default: 0.5 }],
  glsl: /* glsl */ `
vec4 fx_prim_blend(vec4 a, vec4 b, float amount) {
  float t = clamp(amount, 0.0, 1.0);
  return vec4(mix(a.rgb, b.rgb, t), max(a.a, b.a * t));
}
`,
  provenance: 'original',
};
