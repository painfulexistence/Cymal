import type { FxPrimitiveDef } from '../types';

/**
 * Subtle animated horizontal CRT scanlines.
 * Provenance: original.
 */
export const scanlinesPrimitive: FxPrimitiveDef = {
  name: 'scanlines',
  tier: 'pixel',
  category: 'color',
  params: [
    { name: 'amount', type: 'f32', default: 0.5 },
    { name: 'density', type: 'f32', default: 900.0 },
    { name: 'speed', type: 'f32', default: 3.0 },
  ],
  glsl: /* glsl */ `
vec4 fx_prim_scanlines(vec4 c, vec2 uv, float amount, float density, float speed) {
  float scan = 0.965 + 0.035 * sin(uv.y * density * 3.14159265 + fx_time * speed);
  float factor = mix(1.0, scan, clamp(amount, 0.0, 1.0));
  return vec4(c.rgb * factor, c.a);
}
`,
  provenance: 'original',
};
