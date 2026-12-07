import type { FxPrimitiveDef } from '../types';

/**
 * Cosine gradient palette remapping driven by input luminance.
 * Maps luminance `l` through `a + b * cos(2*pi*(c * l + d + shift))` and blends by `amount`.
 * Provenance: original.
 */
export const cosinePalettePrimitive: FxPrimitiveDef = {
  name: 'cosinePalette',
  tier: 'pixel',
  category: 'color',
  params: [
    { name: 'amount', type: 'f32', default: 0.5 },
    { name: 'shift', type: 'f32', default: 0.0 },
    { name: 'freq', type: 'f32', default: 1.0 },
  ],
  glsl: /* glsl */ `
vec4 fx_prim_cosinePalette(vec4 c, vec2 uv, float amount, float shift, float freq) {
  float a = max(c.a, 1e-4);
  vec3 rgb = c.rgb / a;
  float luma = dot(rgb, vec3(0.299, 0.587, 0.114));
  float t = luma * freq + shift + fx_time * 0.08;
  vec3 pal = vec3(0.5) + vec3(0.5) * cos(6.2831853 * (vec3(1.0) * t + vec3(0.0, 0.33, 0.67)));
  vec3 mapped = mix(rgb, pal * smoothstep(0.02, 0.25, luma), clamp(amount, 0.0, 1.0));
  return vec4(mapped * c.a, c.a);
}
`,
  provenance: 'original',
};
