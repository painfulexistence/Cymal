import type { FxPrimitiveDef } from '../types';

/**
 * Clean-room MIT premultiplied-alpha-safe YIQ hue rotation (`amount` in turns, 1.0 = 360deg).
 * Uses unified color primitive signature `vec4 f(vec4 c, vec2 uv, ...params)`.
 */
export const huePrimitive: FxPrimitiveDef = {
  name: 'hue',
  tier: 'pixel',
  category: 'color',
  params: [{ name: 'amount', type: 'f32', default: 0.0 }],
  glsl: /* glsl */ `
vec4 fx_prim_hue(vec4 col, vec2 uv, float amount) {
  float a = col.a;
  if (a < 0.0001) return col;
  vec3 rgb = col.rgb / a;
  float rad = amount * 6.28318530718;
  float c = cos(rad);
  float s = sin(rad);
  mat3 m = mat3(
    0.299 + 0.701 * c + 0.168 * s, 0.587 - 0.587 * c + 0.330 * s, 0.114 - 0.114 * c - 0.497 * s,
    0.299 - 0.299 * c - 0.328 * s, 0.587 + 0.413 * c + 0.035 * s, 0.114 - 0.114 * c + 0.292 * s,
    0.299 - 0.300 * c + 1.250 * s, 0.587 - 0.588 * c - 1.050 * s, 0.114 + 0.886 * c - 0.203 * s
  );
  vec3 rotated = clamp(rgb * m, 0.0, 1.0);
  return vec4(rotated * a, a);
}
`,
  provenance: 'original',
};
