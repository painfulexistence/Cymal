import type { FxPrimitiveDef } from '../types';

/**
 * Filmic ACES rational-polynomial tone mapping with exposure control.
 * Provenance: original (standard ACES filmic rational fit).
 */
export const acesTonemapPrimitive: FxPrimitiveDef = {
  name: 'acesTonemap',
  tier: 'pixel',
  category: 'color',
  params: [{ name: 'exposure', type: 'f32', default: 1.0 }],
  glsl: /* glsl */ `
vec4 fx_prim_acesTonemap(vec4 c, vec2 uv, float exposure) {
  float a = max(c.a, 1e-4);
  vec3 x = (c.rgb / a) * max(0.0, exposure);
  vec3 mapped = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  return vec4(mapped * c.a, c.a);
}
`,
  provenance: 'original',
};
