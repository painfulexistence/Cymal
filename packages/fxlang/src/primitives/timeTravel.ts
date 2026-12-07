import type { FxPrimitiveDef } from '../types';

/**
 * 3D raymarched infinite box-frame lattice + distant octahedron + twisted surreal tunnel
 * with high-frequency cosine palette shimmer and white exponential fog.
 * `pixel` / `source` generator primitive.
 *
 * Provenance: original (adapted from the author's personal `glslStudio/time_travel.frag`).
 */
export const timeTravelPrimitive: FxPrimitiveDef = {
  name: 'timeTravel',
  tier: 'pixel',
  category: 'source',
  params: [
    { name: 'speed', type: 'f32', default: 0.5 },
    { name: 'twist', type: 'f32', default: 0.25 },
    { name: 'wave', type: 'f32', default: 0.02 },
    { name: 'acidFreq', type: 'f32', default: 100.0 },
  ],
  glsl: /* glsl */ `
vec3 fx_tt_palette(float t) {
  vec3 a = vec3(0.288, 0.303, 0.466);
  vec3 b = vec3(0.806, 0.664, 0.998);
  vec3 c = vec3(1.253, 0.992, 1.569);
  vec3 d = vec3(3.379, 3.574, 3.026);
  return a + b * cos(6.2831853 * (c * t + d));
}

mat2 fx_tt_rot2(float angle) {
  float ca = cos(angle);
  float sa = sin(angle);
  return mat2(ca, -sa, sa, ca);
}

float fx_tt_boxFrame(vec3 p, vec3 size, float e) {
  vec3 d = abs(p) - size;
  vec3 q = abs(d + e) - e;
  return min(
    min(
      length(max(vec3(d.x, q.y, q.z), 0.0)) + min(max(d.x, max(q.y, q.z)), 0.0),
      length(max(vec3(q.x, d.y, q.z), 0.0)) + min(max(q.x, max(d.y, q.z)), 0.0)
    ),
    length(max(vec3(q.x, q.y, d.z), 0.0)) + min(max(q.x, max(q.y, d.z)), 0.0)
  );
}

float fx_tt_octahedron(vec3 p, float size) {
  p = abs(p);
  float m = p.x + p.y + p.z - size;
  vec3 q;
  if (3.0 * p.x < m) q = p.xyz;
  else if (3.0 * p.y < m) q = p.yzx;
  else if (3.0 * p.z < m) q = p.zxy;
  else return m * 0.57735027;
  float k = clamp(0.5 * (q.z - q.y + size), 0.0, size);
  return length(vec3(q.x, q.y - size + k, q.z - k));
}

vec2 fx_tt_union(vec2 a, vec2 b) {
  return a.x < b.x ? a : b;
}

vec2 fx_tt_map(vec3 p, float speed) {
  vec3 q = p;
  q.z -= speed * fx_time;
  q = fract(q) - 0.5;
  vec2 obj1 = vec2(fx_tt_boxFrame(q, vec3(0.1), 0.025), 0.5);
  vec2 obj2 = vec2(fx_tt_octahedron(p - vec3(0.0, 0.0, 20.0), 4.0), 1.5);
  vec2 plane1 = vec2(abs(p.y + 5.0), 2.5);
  return fx_tt_union(plane1, fx_tt_union(obj1, obj2));
}

vec3 fx_tt_normal(vec3 p, float speed) {
  vec2 e = vec2(0.01, 0.0);
  return normalize(vec3(
    fx_tt_map(p + e.xyy, speed).x - fx_tt_map(p - e.xyy, speed).x,
    fx_tt_map(p + e.yxy, speed).x - fx_tt_map(p - e.yxy, speed).x,
    fx_tt_map(p + e.yyx, speed).x - fx_tt_map(p - e.yyx, speed).x
  ));
}

vec4 fx_prim_timeTravel(vec2 uv, float speed, float twist, float wave, float acidFreq) {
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
    p.xy *= fx_tt_rot2(dist * twist);
    p.y += sin(2.2 * dist) * wave;

    vec2 hit = fx_tt_map(p, speed);
    dist += hit.x;
    id = hit.y;
    hitPos = p;
    if (hit.x <= 0.002 || dist > MAX_DIST) break;
  }

  vec3 col = skyColor;
  if (dist <= MAX_DIST) {
    vec3 norm = fx_tt_normal(hitPos, speed);
    vec3 lightDir = normalize(lightPos - hitPos);
    float diff = dist / MAX_DIST;
    float spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
    float fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
    vec3 baseTint = id > 2.0
      ? vec3(0.3, 0.6, 0.4)
      : (id > 1.0 ? vec3(0.8, 0.3, 0.6) : vec3(1.0, 0.8, 0.5));
    col = (diff * baseTint + pow(spec, 10.0) * fresnel) * lightColor;
    col += fx_tt_palette(dist * acidFreq) * 0.5;
  }

  col = mix(col, vec3(1.0), 1.0 - exp(-0.0001 * dist * dist * dist));
  col = pow(max(col, vec3(0.0)), vec3(0.4545));
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`,
  provenance: 'original',
};
