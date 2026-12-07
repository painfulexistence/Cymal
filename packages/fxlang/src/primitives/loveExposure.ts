import type { FxPrimitiveDef } from '../types';

/**
 * Value-noise heightfield normal-map coloring with organic heartbeat pulse modulation.
 * `pixel` / `source` generator primitive.
 *
 * Provenance: original (adapted from the author's personal `glslStudio/love_exposure.frag`).
 */
export const loveExposurePrimitive: FxPrimitiveDef = {
  name: 'loveExposure',
  tier: 'pixel',
  category: 'source',
  params: [
    { name: 'scale', type: 'f32', default: 7.0 },
    { name: 'speed', type: 'f32', default: 0.2 },
    { name: 'pulseAmp', type: 'f32', default: 1.0 },
  ],
  glsl: /* glsl */ `
float fx_le_rand(vec2 st, float t) {
  return fract(sin(dot(st, vec2(12.9898, 78.233))) * t);
}

float fx_le_vnoise(vec2 p, float t) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = fx_le_rand(i, t);
  float b = fx_le_rand(i + vec2(1.0, 0.0), t);
  float c = fx_le_rand(i + vec2(0.0, 1.0), t);
  float d = fx_le_rand(i + vec2(1.0, 1.0), t);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec4 fx_prim_loveExposure(vec2 uv, float scale, float speed, float pulseAmp) {
  float t = (fx_time + 12.0) * speed;
  vec2 pos = vec2(uv.x, 1.0 - uv.y) * max(1.0, scale);

  float eps = 0.002;
  float nx = -(fx_le_vnoise(pos + vec2(eps, 0.0), t) - fx_le_vnoise(pos - vec2(eps, 0.0), t)) / (2.0 * eps);
  float nz = -(fx_le_vnoise(pos + vec2(0.0, eps), t) - fx_le_vnoise(pos - vec2(0.0, eps), t)) / (2.0 * eps);
  vec3 norm = normalize(vec3(nx, 1.0, nz));

  vec3 col = norm.yzx + 0.5;
  float heartbeat = 1.5 + (atan(sin(fx_time * 3.14159265 * 2.47) * 3.0) / 3.14159265) * pulseAmp;
  col *= heartbeat;
  col = mix(col, vec3(1.0), 0.1);
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`,
  provenance: 'original',
};
