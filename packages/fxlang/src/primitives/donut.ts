import type { FxPrimitiveDef } from '../types';

/**
 * 3D raymarched infinite torus tunnel with helical twist, wave distortion, and acid cosine palette.
 * `pixel` / `source` generator primitive: requires no upstream texture and fuses with any downstream
 * `coord`, `color`, or `combine` primitives into a single pass.
 *
 * Provenance: original (adapted from the author's personal `glslStudio/donut.frag`).
 */
export const donutPrimitive: FxPrimitiveDef = {
  name: 'donut',
  tier: 'pixel',
  category: 'source',
  params: [
    { name: 'speed', type: 'f32', default: 0.5 },
    { name: 'twist', type: 'f32', default: 0.25 },
    { name: 'wave', type: 'f32', default: 0.25 },
    { name: 'acidFreq', type: 'f32', default: 5.0 },
  ],
  glsl: /* glsl */ `
vec3 fx_dn_palette(float t) {
  vec3 a = vec3(0.746, 0.815, 0.846);
  vec3 b = vec3(0.195, 0.283, 0.187);
  vec3 c = vec3(1.093, 1.417, 1.405);
  vec3 d = vec3(5.435, 2.400, 5.741);
  return a + b * cos(6.2831853 * (c * t + d));
}

mat2 fx_dn_rot2(float angle) {
  float ca = cos(angle);
  float sa = sin(angle);
  return mat2(ca, -sa, sa, ca);
}

vec2 fx_dn_union(vec2 a, vec2 b) {
  return a.x < b.x ? a : b;
}

vec2 fx_dn_map(vec3 p, float speed) {
  vec3 q = p;
  q.z -= speed * fx_time;
  q = fract(q) - 0.5;
  vec2 torusQ = vec2(length(q.xz) - 0.1, q.y);
  vec2 obj1 = vec2(length(torusQ) - 0.075, 0.5);
  vec2 obj2 = vec2(length(p - vec3(0.0, 0.0, 20.0)) - 4.0, 1.5);
  vec2 plane1 = vec2(abs(p.y + 5.0), 2.5);
  return fx_dn_union(plane1, fx_dn_union(obj1, obj2));
}

vec3 fx_dn_normal(vec3 p, float speed) {
  vec2 e = vec2(0.01, 0.0);
  return normalize(vec3(
    fx_dn_map(p + e.xyy, speed).x - fx_dn_map(p - e.xyy, speed).x,
    fx_dn_map(p + e.yxy, speed).x - fx_dn_map(p - e.yxy, speed).x,
    fx_dn_map(p + e.yyx, speed).x - fx_dn_map(p - e.yyx, speed).x
  ));
}

vec4 fx_prim_donut(vec2 uv, float speed, float twist, float wave, float acidFreq) {
  vec2 res = max(fx_resolution, vec2(1.0));
  float aspect = res.x / res.y;
  vec2 pUv = vec2(uv.x - 0.5, 0.5 - uv.y) * vec2(aspect, 1.0);

  vec3 ro = vec3(0.0, 0.0, 0.0);
  vec3 rd = normalize(vec3(pUv, 1.5));
  vec3 lightPos = vec3(0.0, 2.0, 10.5);
  vec3 lightColor = vec3(0.5);
  vec3 skyColor = vec3(0.835, 1.0, 1.0);

  const float MAX_DIST = 80.0;
  float dist = 0.1;
  float id = 0.0;
  vec3 hitPos = ro;
  for (int i = 0; i < 96; i++) {
    vec3 p = ro + rd * dist;
    p.xy *= fx_dn_rot2(dist * twist);
    p.y += cos(5.2 * dist) * wave;

    vec2 hit = fx_dn_map(p, speed);
    dist += hit.x;
    id = hit.y;
    hitPos = p;
    if (hit.x <= 0.002 || dist > MAX_DIST) break;
  }

  vec3 col = skyColor;
  if (dist <= MAX_DIST) {
    vec3 norm = fx_dn_normal(hitPos, speed);
    vec3 lightDir = normalize(lightPos - hitPos);
    float diff = dist / MAX_DIST;
    float spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
    float fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
    vec3 baseTint = id > 2.0
      ? vec3(0.3, 0.6, 0.4)
      : (id > 1.0 ? vec3(0.8, 0.3, 0.6) : vec3(1.0, 0.8, 0.5));
    col = (diff * baseTint + pow(spec, 10.0) * fresnel) * lightColor;
    col += fx_dn_palette(dist * acidFreq) * 0.75;
  }

  col = mix(col, skyColor, 1.0 - exp(-0.0002 * dist * dist * dist));
  col = pow(max(col, vec3(0.0)), vec3(0.4545));
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`,
  provenance: 'original',
};
