import type { FxPrimitiveDef } from '../types';

/**
 * Animated organic film grain overlay.
 * Provenance: original.
 */
export const filmGrainPrimitive: FxPrimitiveDef = {
  name: 'filmGrain',
  tier: 'pixel',
  category: 'color',
  params: [
    { name: 'amount', type: 'f32', default: 0.06 },
    { name: 'speed', type: 'f32', default: 24.0 },
  ],
  glsl: /* glsl */ `
vec4 fx_prim_filmGrain(vec4 c, vec2 uv, float amount, float speed) {
  float frame = floor(fx_time * max(1.0, speed));
  vec2 seed = uv * max(fx_resolution, vec2(1.0)) + vec2(frame * 17.3, frame * 31.7);
  float n = fract(sin(dot(seed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  vec3 outRgb = clamp(c.rgb + vec3(n * amount) * c.a, 0.0, 1.0);
  return vec4(outRgb, c.a);
}
`,
  provenance: 'original',
};
