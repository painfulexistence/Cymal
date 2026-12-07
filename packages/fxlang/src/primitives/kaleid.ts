import type { FxPrimitiveDef } from '../types';

/**
 * Clean-room MIT polar kaleidoscope coordinate fold around `center`.
 * - `sides`: number of mirrored radial segments (clamped >= 1; default 6).
 * - `strength`: blend between identity UV (0) and full kaleidoscope fold (1).
 * - `center`: focal point in normalized [0, 1] UV space (default [0.5, 0.5]).
 */
export const kaleidPrimitive: FxPrimitiveDef = {
  name: 'kaleid',
  tier: 'pixel',
  category: 'coord',
  params: [
    { name: 'sides', type: 'f32', default: 6.0 },
    { name: 'strength', type: 'f32', default: 1.0 },
    { name: 'center', type: 'vec2', default: [0.5, 0.5] },
  ],
  glsl: /* glsl */ `
vec2 fx_prim_kaleid(vec2 uv, float sides, float strength, vec2 center) {
  float n = max(1.0, sides);
  vec2 res = max(fx_resolution, vec2(1.0));
  float aspect = res.x / res.y;
  vec2 d = uv - center;
  vec2 dIso = vec2(d.x * aspect, d.y);
  float r = length(dIso);
  float angle = atan(dIso.y, dIso.x);
  float sector = 6.28318530718 / n;
  float wrapped = mod(angle + 3.14159265359, sector);
  float folded = abs(wrapped - sector * 0.5);
  vec2 kIso = vec2(cos(folded), sin(folded)) * r;
  vec2 kUv = center + vec2(kIso.x / aspect, kIso.y);
  return mix(uv, kUv, clamp(strength, 0.0, 1.0));
}
`,
  provenance: 'original',
};
