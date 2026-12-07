import type { FxPrimitiveDef } from '../types';

/** Clean-room MIT centered coordinate zoom (`amount > 1` zooms in, `< 1` zooms out). */
export const scalePrimitive: FxPrimitiveDef = {
  name: 'scale',
  tier: 'pixel',
  category: 'coord',
  params: [
    { name: 'amount', type: 'f32', default: 1.0 },
    { name: 'center', type: 'vec2', default: [0.5, 0.5] },
  ],
  glsl: /* glsl */ `
vec2 fx_prim_scale(vec2 uv, float amount, vec2 center) {
  float s = max(0.001, amount);
  return center + (uv - center) / s;
}
`,
  provenance: 'original',
};
