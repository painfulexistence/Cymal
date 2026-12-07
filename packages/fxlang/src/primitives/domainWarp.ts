import type { FxPrimitiveDef } from '../types';

/**
 * Two-stage FBM value-noise domain warping for organic fluid/ink UV distortion.
 * Provenance: original.
 */
export const domainWarpPrimitive: FxPrimitiveDef = {
  name: 'domainWarp',
  tier: 'pixel',
  category: 'coord',
  params: [
    { name: 'amount', type: 'f32', default: 0.03 },
    { name: 'scale', type: 'f32', default: 4.0 },
    { name: 'speed', type: 'f32', default: 0.35 },
  ],
  glsl: /* glsl */ `
float fx_dw_hash(vec2 p) {
  vec2 q = fract(p * vec2(127.1, 311.7));
  q += dot(q, q + 19.19);
  return fract(q.x * q.y);
}

float fx_dw_noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = fx_dw_hash(i);
  float b = fx_dw_hash(i + vec2(1.0, 0.0));
  float c = fx_dw_hash(i + vec2(0.0, 1.0));
  float d = fx_dw_hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fx_dw_fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    v += amp * fx_dw_noise(p);
    p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.02;
    amp *= 0.5;
  }
  return v;
}

vec2 fx_prim_domainWarp(vec2 uv, float amount, float scale, float speed) {
  float t = fx_time * speed;
  vec2 p = uv * max(0.5, scale);
  vec2 q = vec2(fx_dw_fbm(p + vec2(0.0, t)), fx_dw_fbm(p + vec2(5.2, -t * 0.8)));
  vec2 r = vec2(fx_dw_fbm(p + 2.5 * q + vec2(1.7, 9.2)), fx_dw_fbm(p + 2.5 * q + vec2(8.3, 2.8)));
  return uv + (r - 0.5) * amount;
}
`,
  provenance: 'original',
};
