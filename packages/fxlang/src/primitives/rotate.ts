import type { FxPrimitiveDef } from '../types';

/** Clean-room MIT aspect-preserving 2D coordinate rotation around `center`. */
export const rotatePrimitive: FxPrimitiveDef = {
  name: 'rotate',
  tier: 'pixel',
  category: 'coord',
  params: [
    { name: 'angle', type: 'f32', default: 0.0 },
    { name: 'speed', type: 'f32', default: 0.0 },
    { name: 'center', type: 'vec2', default: [0.5, 0.5] },
  ],
  glsl: /* glsl */ `
vec2 fx_prim_rotate(vec2 uv, float angle, float speed, vec2 center) {
  float a = angle + fx_time * speed;
  float c = cos(a);
  float s = sin(a);
  vec2 res = max(fx_resolution, vec2(1.0));
  float aspect = res.x / res.y;
  vec2 d = uv - center;
  vec2 dIso = vec2(d.x * aspect, d.y);
  vec2 rIso = vec2(dIso.x * c - dIso.y * s, dIso.x * s + dIso.y * c);
  return center + vec2(rIso.x / aspect, rIso.y);
}
`,
  provenance: 'original',
};
