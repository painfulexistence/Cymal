import type { FxPrimitiveDef } from '../types';

/**
 * Dreamy FBM heightfield terrain flight with Palette 3 pastel sky, rim lighting, and exponential mist.
 * `pixel` / `source` generator primitive (adaptive terrain raymarch tuned for 60fps in browser).
 *
 * Provenance: original (adapted from the author's personal `glslStudio/summertime.frag`).
 */
export const summertimePrimitive: FxPrimitiveDef = {
  name: 'summertime',
  tier: 'pixel',
  category: 'source',
  params: [
    { name: 'speed', type: 'f32', default: 5.0 },
    { name: 'altitude', type: 'f32', default: 5.5 },
    { name: 'fogDensity', type: 'f32', default: 0.00022 },
  ],
  glsl: /* glsl */ `
float fx_st_hash(vec2 p) {
  return fract(sin(dot(p, vec2(34.2323, 12.3235))) * 43758.5453);
}

float fx_st_vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = fx_st_hash(i);
  float b = fx_st_hash(i + vec2(1.0, 0.0));
  float c = fx_st_hash(i + vec2(0.0, 1.0));
  float d = fx_st_hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec3 fx_st_palette(float t) {
  vec3 a = vec3(0.420, 0.696, 0.625);
  vec3 b = vec3(0.791, 0.182, 0.271);
  vec3 c = vec3(0.368, 0.650, 0.103);
  vec3 d = vec3(0.913, 3.624, 0.320);
  return a + b * cos(6.2831853 * (c * t + d));
}

float fx_st_terrain(vec2 p, int octaves) {
  float h = 0.2;
  float weight = 1.2;
  float mult = 0.4;
  for (int i = 0; i < 10; i++) {
    if (i >= octaves) break;
    h += weight * fx_st_vnoise(p * mult);
    weight *= 0.5;
    mult *= 2.0;
  }
  return h;
}

vec3 fx_st_normal(vec3 p) {
  float e = 0.025;
  float hx = fx_st_terrain(p.xz + vec2(e, 0.0), 8) - fx_st_terrain(p.xz - vec2(e, 0.0), 8);
  float hz = fx_st_terrain(p.xz + vec2(0.0, e), 8) - fx_st_terrain(p.xz - vec2(0.0, e), 8);
  return normalize(vec3(-hx, 2.0 * e, -hz));
}

mat3 fx_st_camera(vec3 pos, vec3 lookAt) {
  vec3 forward = normalize(lookAt - pos);
  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
  vec3 up = normalize(cross(right, forward));
  return mat3(right, up, forward);
}

vec4 fx_prim_summertime(vec2 uv, float speed, float altitude, float fogDensity) {
  vec2 res = max(fx_resolution, vec2(1.0));
  float aspect = res.x / res.y;
  vec2 pUv = vec2(uv.x - 0.5, 0.5 - uv.y) * vec2(aspect, 1.0);

  float zTravel = fx_time * speed;
  vec3 ro = vec3(0.0, altitude + sin(fx_time * 0.18) * 0.65, zTravel);
  vec3 target = vec3(0.0, 0.0, zTravel + 20.0);
  vec3 rd = fx_st_camera(ro, target) * normalize(vec3(pUv, 1.5));

  vec3 lightPos = vec3(0.0, 10.0, zTravel + 10.5);
  vec3 skyColor = fx_st_palette(fx_st_vnoise(pUv + vec2(0.0, fx_time * 0.03)));

  const float MAX_DIST = 75.0;
  float dist = 0.2;
  bool hit = false;
  for (int i = 0; i < 72; i++) {
    vec3 p = ro + rd * dist;
    float h = fx_st_terrain(p.xz, 5);
    float d = p.y - h;
    if (d <= 0.015) {
      hit = true;
      break;
    }
    dist += max(0.08, d * 0.48);
    if (dist > MAX_DIST) break;
  }

  vec3 col = skyColor;
  if (hit) {
    vec3 pos = ro + rd * dist;
    vec3 norm = fx_st_normal(pos);
    vec3 lightDir = normalize(lightPos - pos);
    float diff = clamp(dot(lightDir, norm), 0.0, 1.0);
    float spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
    float fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
    col = (diff * vec3(0.3, 0.6, 0.4) + pow(spec, 10.0) * fresnel) * 0.5;
    col += fresnel * 0.4;
    col += fx_st_palette(fx_st_vnoise(pos.xz * 0.4) * dist * 0.25) * 0.72;
  }

  col = mix(col, skyColor, 1.0 - exp(-fogDensity * dist * dist * dist));
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`,
  provenance: 'original',
};
