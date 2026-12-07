import type { FxPrimitiveDef } from '../types';

/**
 * Optical tinted echo combine: blends a secondary (typically scaled) chain over the primary
 * with chromatic tinting and highlight preservation.
 * Provenance: original.
 */
export const tintedEchoPrimitive: FxPrimitiveDef = {
  name: 'tintedEcho',
  tier: 'pixel',
  category: 'combine',
  chainArgs: ['echo'],
  params: [
    { name: 'amount', type: 'f32', default: 0.32 },
    { name: 'tint', type: 'vec4', default: [1.15, 0.82, 1.25, 1.0] },
  ],
  glsl: /* glsl */ `
vec4 fx_prim_tintedEcho(vec4 base, vec4 echo, float amount, vec4 tint) {
  vec3 tinted = echo.rgb * tint.rgb;
  vec3 mixed = max(base.rgb, base.rgb * 0.86 + tinted * amount);
  return vec4(mixed, max(base.a, echo.a));
}
`,
  provenance: 'original',
};
