import type { FxPrimitiveDef } from '../types';

export const solidPrimitive: FxPrimitiveDef = {
  name: 'solid',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'V4Field2D',
  params: [
    { name: 'r', type: 'f32', default: 0.0 },
    { name: 'g', type: 'f32', default: 0.0 },
    { name: 'b', type: 'f32', default: 0.0 },
    { name: 'a', type: 'f32', default: 1.0 },
  ],
  glsl: `
vec4 fx_prim_solid(vec2 uv, float r, float g, float b, float a) {
  return clamp(vec4(r, g, b, a), vec4(0.0), vec4(1.0));
}
`,
  wgsl: `
fn fx_prim_solid(uv: vec2<f32>, r: f32, g: f32, b: f32, a: f32) -> vec4<f32> {
  return clamp(vec4<f32>(r, g, b, a), vec4<f32>(0.0), vec4<f32>(1.0));
}
`,
  provenance: 'original',
};

export const gradientPrimitive: FxPrimitiveDef = {
  name: 'gradient',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'V4Field2D',
  params: [{ name: 'speed', type: 'f32', default: 0.0 }],
  glsl: `
vec4 fx_prim_gradient(vec2 uv, float speed) {
  float b = 0.5 + 0.5 * sin(fx_time * speed);
  return vec4(clamp(uv.x, 0.0, 1.0), clamp(uv.y, 0.0, 1.0), b, 1.0);
}
`,
  wgsl: `
fn fx_prim_gradient(uv: vec2<f32>, speed: f32) -> vec4<f32> {
  let b = 0.5 + 0.5 * sin(fxUniforms.fx_time * speed);
  return vec4<f32>(clamp(uv.x, 0.0, 1.0), clamp(uv.y, 0.0, 1.0), b, 1.0);
}
`,
  provenance: 'original',
};

export const heartbeatPrimitive: FxPrimitiveDef = {
  name: 'heartbeat',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'V4Field2D',
  outputDomain: 'V4Field2D',
  params: [{ name: 'pulseAmp', type: 'f32', default: 0.6 }],
  glsl: `
vec4 fx_prim_heartbeat(vec4 c, vec2 uv, float pulseAmp) {
  float hb = 1.5 + (atan(sin(fx_time * 3.14159265 * 2.47) * 3.0) / 3.14159265) * pulseAmp;
  vec3 col = mix(c.rgb * hb, vec3(1.0), 0.1);
  return vec4(clamp(col, vec3(0.0), vec3(1.0)), c.a);
}
`,
  wgsl: `
fn fx_prim_heartbeat(c: vec4<f32>, uv: vec2<f32>, pulseAmp: f32) -> vec4<f32> {
  let hb = 1.5 + (atan(sin(fxUniforms.fx_time * 3.14159265 * 2.47) * 3.0) / 3.14159265) * pulseAmp;
  let col = mix(c.rgb * vec3<f32>(hb), vec3<f32>(1.0), vec3<f32>(0.1));
  return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), c.a);
}
`,
  provenance: 'original',
};

export const vnoisePrimitive: FxPrimitiveDef = {
  name: 'vnoise',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'SField2D',
  params: [
    { name: 'scale', type: 'f32', default: 7.0 },
    { name: 'speed', type: 'f32', default: 0.2 },
  ],
  glsl: `
float fx_sc_vnoise_rand(vec2 st, float t) {
  return fract(sin(dot(st, vec2(12.9898, 78.233))) * t);
}

float fx_prim_vnoise(vec2 uv, float scale, float speed) {
  float t = (fx_time + 12.0) * speed;
  vec2 p = vec2(uv.x, 1.0 - uv.y) * max(1.0, scale);
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = fx_sc_vnoise_rand(i, t);
  float b = fx_sc_vnoise_rand(i + vec2(1.0, 0.0), t);
  float c = fx_sc_vnoise_rand(i + vec2(0.0, 1.0), t);
  float d = fx_sc_vnoise_rand(i + vec2(1.0, 1.0), t);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`,
  wgsl: `
fn fx_sc_vnoise_rand(st: vec2<f32>, t: f32) -> f32 {
  return fract(sin(dot(st, vec2<f32>(12.9898, 78.233))) * t);
}

fn fx_prim_vnoise(uv: vec2<f32>, scale: f32, speed: f32) -> f32 {
  let t = (fxUniforms.fx_time + 12.0) * speed;
  let p = vec2<f32>(uv.x, 1.0 - uv.y) * vec2<f32>(max(1.0, scale));
  let i = floor(p);
  let f = fract(p);
  let a = fx_sc_vnoise_rand(i, t);
  let b = fx_sc_vnoise_rand(i + vec2<f32>(1.0, 0.0), t);
  let c = fx_sc_vnoise_rand(i + vec2<f32>(0.0, 1.0), t);
  let d = fx_sc_vnoise_rand(i + vec2<f32>(1.0, 1.0), t);
  let u = f * f * (vec2<f32>(3.0) - vec2<f32>(2.0) * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`,
  provenance: 'original',
};

export const fbmPrimitive: FxPrimitiveDef = {
  name: 'fbm',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'SField2D',
  params: [
    { name: 'octaves', type: 'f32', default: 4.0, structural: true },
    { name: 'gain', type: 'f32', default: 0.5 },
    { name: 'lacunarity', type: 'f32', default: 2.0 },
    { name: 'scale', type: 'f32', default: 4.0 },
    { name: 'speed', type: 'f32', default: 0.15 },
  ],
  glsl: `
float fx_sc_fbm_hash(vec2 p) {
  vec2 q = fract(p * vec2(127.1, 311.7));
  q += dot(q, q + 19.19);
  return fract(q.x * q.y);
}

float fx_sc_fbm_noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(fx_sc_fbm_hash(i), fx_sc_fbm_hash(i + vec2(1.0, 0.0)), u.x),
    mix(fx_sc_fbm_hash(i + vec2(0.0, 1.0)), fx_sc_fbm_hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fx_prim_fbm(vec2 uv, float octaves, float gain, float lacunarity, float scale, float speed) {
  vec2 p = uv * max(0.5, scale) + vec2(0.0, fx_time * speed);
  float amp = 0.5;
  float total = 0.0;
  float norm = 0.0;
  int count = clamp(int(floor(octaves + 0.5)), 1, 12);
  for (int i = 0; i < 12; i++) {
    if (i >= count) break;
    total += amp * fx_sc_fbm_noise(p);
    norm += amp;
    p = vec2(0.8 * p.x - 0.6 * p.y, 0.6 * p.x + 0.8 * p.y) * max(1.0, lacunarity);
    amp *= clamp(gain, 0.05, 0.95);
  }
  return total / max(norm, 0.0001);
}
`,
  wgsl: `
fn fx_sc_fbm_hash(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(127.1, 311.7));
  q = q + vec2<f32>(dot(q, q + vec2<f32>(19.19)));
  return fract(q.x * q.y);
}

fn fx_sc_fbm_noise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (vec2<f32>(3.0) - vec2<f32>(2.0) * f);
  return mix(
    mix(fx_sc_fbm_hash(i), fx_sc_fbm_hash(i + vec2<f32>(1.0, 0.0)), u.x),
    mix(fx_sc_fbm_hash(i + vec2<f32>(0.0, 1.0)), fx_sc_fbm_hash(i + vec2<f32>(1.0, 1.0)), u.x),
    u.y
  );
}

fn fx_prim_fbm(uv: vec2<f32>, octaves: f32, gain: f32, lacunarity: f32, scale: f32, speed: f32) -> f32 {
  var p = uv * vec2<f32>(max(0.5, scale)) + vec2<f32>(0.0, fxUniforms.fx_time * speed);
  var amp: f32 = 0.5;
  var total: f32 = 0.0;
  var norm: f32 = 0.0;
  let count: i32 = clamp(i32(floor(octaves + 0.5)), 1, 12);
  let lac = max(1.0, lacunarity);
  let g = clamp(gain, 0.05, 0.95);
  for (var i: i32 = 0; i < 12; i = i + 1) {
    if (i >= count) { break; }
    total = total + amp * fx_sc_fbm_noise(p);
    norm = norm + amp;
    p = vec2<f32>(0.8 * p.x - 0.6 * p.y, 0.6 * p.x + 0.8 * p.y) * vec2<f32>(lac);
    amp = amp * g;
  }
  return total / max(norm, 0.0001);
}
`,
  provenance: 'original',
};

export const heightmapNormalPrimitive: FxPrimitiveDef = {
  name: 'heightmapNormal',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'SField2D',
  outputDomain: 'V3Field2D',
  hoistUpstream: true,
  params: [
    { name: 'eps', type: 'f32', default: 0.002 },
    { name: 'strength', type: 'f32', default: 1.0 },
  ],
  emitBridge({ id, upstreamFn, uvGlsl, uvWgsl, glslParams, wgslParams }) {
    const fnName = `fx_heightmap_normal_${id}`;
    const [epsGlsl, strengthGlsl] = glslParams;
    const [epsWgsl, strengthWgsl] = wgslParams;
    return {
      glslHelper: `
vec3 ${fnName}(vec2 uv, float eps, float strength) {
  float e = max(eps, 0.0001);
  float dx = (${upstreamFn}(uv + vec2(e, 0.0)) - ${upstreamFn}(uv - vec2(e, 0.0))) / (2.0 * e);
  float dz = (${upstreamFn}(uv + vec2(0.0, e)) - ${upstreamFn}(uv - vec2(0.0, e))) / (2.0 * e);
  return normalize(vec3(-dx * strength, 1.0, -dz * strength));
}
`,
      wgslHelper: `
fn ${fnName}(uv: vec2<f32>, eps: f32, strength: f32) -> vec3<f32> {
  let e = max(eps, 0.0001);
  let dx = (${upstreamFn}(uv + vec2<f32>(e, 0.0)) - ${upstreamFn}(uv - vec2<f32>(e, 0.0))) / (2.0 * e);
  let dz = (${upstreamFn}(uv + vec2<f32>(0.0, e)) - ${upstreamFn}(uv - vec2<f32>(0.0, e))) / (2.0 * e);
  return normalize(vec3<f32>(-dx * strength, 1.0, -dz * strength));
}
`,
      glslExpr: `${fnName}(${uvGlsl}, ${epsGlsl}, ${strengthGlsl})`,
      wgslExpr: `${fnName}(${uvWgsl}, ${epsWgsl}, ${strengthWgsl})`,
    };
  },
  provenance: 'original',
};

export const normalColorPrimitive: FxPrimitiveDef = {
  name: 'normalColor',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'V3Field2D',
  outputDomain: 'V4Field2D',
  params: [
    {
      name: 'swizzle',
      type: 'f32',
      default: 1.0,
      structural: true,
      enumValues: ['xyz', 'yzx', 'zxy'],
    },
  ],
  glsl: `
vec4 fx_prim_normalColor(vec3 n, vec2 uv, float swizzle) {
  vec3 c = swizzle < 0.5 ? n.xyz : (swizzle < 1.5 ? n.yzx : n.zxy);
  return vec4(clamp(c + 0.5, vec3(0.0), vec3(1.0)), 1.0);
}
`,
  wgsl: `
fn fx_prim_normalColor(n: vec3<f32>, uv: vec2<f32>, swizzle: f32) -> vec4<f32> {
  var c: vec3<f32>;
  if (swizzle < 0.5) {
    c = n.xyz;
  } else if (swizzle < 1.5) {
    c = n.yzx;
  } else {
    c = n.zxy;
  }
  return vec4<f32>(clamp(c + vec3<f32>(0.5), vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
`,
  provenance: 'original',
};

export const lambertPrimitive: FxPrimitiveDef = {
  name: 'lambert',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'V3Field2D',
  outputDomain: 'V4Field2D',
  params: [
    { name: 'lightDir', type: 'vec4', default: [0.4, 0.8, 0.4, 0.15] },
    { name: 'tint', type: 'vec4', default: [1.0, 1.0, 1.0, 1.0] },
  ],
  glsl: `
vec4 fx_prim_lambert(vec3 n, vec2 uv, vec4 lightDir, vec4 tint) {
  vec3 l = normalize(lightDir.xyz + vec3(0.0, 0.0001, 0.0));
  float ambient = clamp(lightDir.w, 0.0, 1.0);
  float diff = max(dot(normalize(n), l), 0.0);
  vec3 rgb = clamp(tint.rgb * (ambient + (1.0 - ambient) * diff), vec3(0.0), vec3(1.0));
  return vec4(rgb, clamp(tint.a, 0.0, 1.0));
}
`,
  wgsl: `
fn fx_prim_lambert(n: vec3<f32>, uv: vec2<f32>, lightDir: vec4<f32>, tint: vec4<f32>) -> vec4<f32> {
  let l = normalize(lightDir.xyz + vec3<f32>(0.0, 0.0001, 0.0));
  let ambient = clamp(lightDir.w, 0.0, 1.0);
  let diff = max(dot(normalize(n), l), 0.0);
  let rgb = clamp(tint.rgb * vec3<f32>(ambient + (1.0 - ambient) * diff), vec3<f32>(0.0), vec3<f32>(1.0));
  return vec4<f32>(rgb, clamp(tint.a, 0.0, 1.0));
}
`,
  provenance: 'original',
};

export const circleSdfPrimitive: FxPrimitiveDef = {
  name: 'circleSdf',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf2D',
  params: [{ name: 'radius', type: 'f32', default: 0.35 }],
  glsl: `
float fx_prim_circleSdf(vec2 uv, float radius) {
  vec2 res = max(fx_resolution, vec2(1.0));
  vec2 p = (uv - vec2(0.5)) * vec2(res.x / res.y, 1.0) * 2.0;
  return length(p) - radius;
}
`,
  wgsl: `
fn fx_prim_circleSdf(uv: vec2<f32>, radius: f32) -> f32 {
  let res = max(fxUniforms.fx_resolution, vec2<f32>(1.0));
  let p = (uv - vec2<f32>(0.5)) * vec2<f32>(res.x / res.y, 1.0) * vec2<f32>(2.0);
  return length(p) - radius;
}
`,
  provenance: 'original',
};

export const boxSdfPrimitive: FxPrimitiveDef = {
  name: 'boxSdf',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf2D',
  params: [
    { name: 'w', type: 'f32', default: 0.35 },
    { name: 'h', type: 'f32', default: 0.35 },
  ],
  glsl: `
float fx_prim_boxSdf(vec2 uv, float w, float h) {
  vec2 res = max(fx_resolution, vec2(1.0));
  vec2 p = (uv - vec2(0.5)) * vec2(res.x / res.y, 1.0) * 2.0;
  vec2 q = abs(p) - vec2(max(w, 0.0), max(h, 0.0));
  return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0);
}
`,
  wgsl: `
fn fx_prim_boxSdf(uv: vec2<f32>, w: f32, h: f32) -> f32 {
  let res = max(fxUniforms.fx_resolution, vec2<f32>(1.0));
  let p = (uv - vec2<f32>(0.5)) * vec2<f32>(res.x / res.y, 1.0) * vec2<f32>(2.0);
  let q = abs(p) - vec2<f32>(max(w, 0.0), max(h, 0.0));
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0);
}
`,
  provenance: 'original',
};

export const roundedBoxSdfPrimitive: FxPrimitiveDef = {
  name: 'roundedBoxSdf',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf2D',
  params: [
    { name: 'w', type: 'f32', default: 0.35 },
    { name: 'h', type: 'f32', default: 0.35 },
    { name: 'r', type: 'f32', default: 0.06 },
  ],
  glsl: `
float fx_prim_roundedBoxSdf(vec2 uv, float w, float h, float r) {
  vec2 res = max(fx_resolution, vec2(1.0));
  vec2 p = (uv - vec2(0.5)) * vec2(res.x / res.y, 1.0) * 2.0;
  vec2 b = vec2(max(w, 0.0), max(h, 0.0));
  float rr = clamp(r, 0.0, min(b.x, b.y));
  vec2 q = abs(p) - (b - vec2(rr));
  return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;
}
`,
  wgsl: `
fn fx_prim_roundedBoxSdf(uv: vec2<f32>, w: f32, h: f32, r: f32) -> f32 {
  let res = max(fxUniforms.fx_resolution, vec2<f32>(1.0));
  let p = (uv - vec2<f32>(0.5)) * vec2<f32>(res.x / res.y, 1.0) * vec2<f32>(2.0);
  let b = vec2<f32>(max(w, 0.0), max(h, 0.0));
  let rr = clamp(r, 0.0, min(b.x, b.y));
  let q = abs(p) - (b - vec2<f32>(rr));
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - rr;
}
`,
  provenance: 'original',
};

export const polygonSdfPrimitive: FxPrimitiveDef = {
  name: 'polygonSdf',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf2D',
  params: [
    { name: 'sides', type: 'f32', default: 5.0 },
    { name: 'radius', type: 'f32', default: 0.35 },
  ],
  glsl: `
float fx_prim_polygonSdf(vec2 uv, float sides, float radius) {
  float n = max(3.0, floor(sides + 0.5));
  vec2 res = max(fx_resolution, vec2(1.0));
  vec2 p = (uv - vec2(0.5)) * vec2(res.x / res.y, 1.0) * 2.0;
  float a = atan(p.y, p.x);
  float seg = 6.28318530718 / n;
  return cos(floor(0.5 + a / seg) * seg - a) * length(p) - radius;
}
`,
  wgsl: `
fn fx_prim_polygonSdf(uv: vec2<f32>, sides: f32, radius: f32) -> f32 {
  let n = max(3.0, floor(sides + 0.5));
  let res = max(fxUniforms.fx_resolution, vec2<f32>(1.0));
  let p = (uv - vec2<f32>(0.5)) * vec2<f32>(res.x / res.y, 1.0) * vec2<f32>(2.0);
  let a = atan2(p.y, p.x);
  let seg = 6.28318530718 / n;
  return cos(floor(0.5 + a / seg) * seg - a) * length(p) - radius;
}
`,
  provenance: 'original',
};

export const starSdfPrimitive: FxPrimitiveDef = {
  name: 'starSdf',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf2D',
  params: [
    { name: 'points', type: 'f32', default: 5.0 },
    { name: 'outerR', type: 'f32', default: 0.4 },
    { name: 'innerR', type: 'f32', default: 0.18 },
  ],
  glsl: `
float fx_prim_starSdf(vec2 uv, float points, float outerR, float innerR) {
  float n = max(2.0, floor(points + 0.5));
  vec2 res = max(fx_resolution, vec2(1.0));
  vec2 p = (uv - vec2(0.5)) * vec2(res.x / res.y, 1.0) * 2.0;
  float sector = 6.28318530718 / n;
  float a = atan(p.y, p.x);
  float aPos = a - sector * floor(a / sector);
  float fa = abs(aPos - sector * 0.5);
  vec2 q = length(p) * vec2(cos(fa), sin(fa));
  vec2 v0 = vec2(max(outerR, 0.001), 0.0);
  vec2 v1 = vec2(cos(sector * 0.5), sin(sector * 0.5)) * max(innerR, 0.001);
  vec2 e = v1 - v0;
  vec2 w = q - v0;
  float t = clamp(dot(w, e) / max(dot(e, e), 0.000001), 0.0, 1.0);
  float d = length(w - e * t);
  float cross2d = e.x * w.y - e.y * w.x;
  return cross2d > 0.0 ? -d : d;
}
`,
  wgsl: `
fn fx_prim_starSdf(uv: vec2<f32>, points: f32, outerR: f32, innerR: f32) -> f32 {
  let n = max(2.0, floor(points + 0.5));
  let res = max(fxUniforms.fx_resolution, vec2<f32>(1.0));
  let p = (uv - vec2<f32>(0.5)) * vec2<f32>(res.x / res.y, 1.0) * vec2<f32>(2.0);
  let sector = 6.28318530718 / n;
  let a = atan2(p.y, p.x);
  let aPos = a - sector * floor(a / sector);
  let fa = abs(aPos - sector * 0.5);
  let q = vec2<f32>(cos(fa), sin(fa)) * vec2<f32>(length(p));
  let v0 = vec2<f32>(max(outerR, 0.001), 0.0);
  let v1 = vec2<f32>(cos(sector * 0.5), sin(sector * 0.5)) * vec2<f32>(max(innerR, 0.001));
  let e = v1 - v0;
  let w = q - v0;
  let t = clamp(dot(w, e) / max(dot(e, e), 0.000001), 0.0, 1.0);
  let d = length(w - e * vec2<f32>(t));
  let cross2d = e.x * w.y - e.y * w.x;
  if (cross2d > 0.0) {
    return -d;
  }
  return d;
}
`,
  provenance: 'original',
};

export const unionSdf2Primitive: FxPrimitiveDef = {
  name: 'union',
  tier: 'pixel',
  category: 'combine',
  inputDomain: 'Sdf2D',
  outputDomain: 'Sdf2D',
  chainArgs: ['other'],
  chainArgDomains: ['Sdf2D'],
  params: [],
  glsl: `
float fx_prim_union(float a, float b) {
  return min(a, b);
}
`,
  wgsl: `
fn fx_prim_union(a: f32, b: f32) -> f32 {
  return min(a, b);
}
`,
  provenance: 'original',
};

export const subtractSdf2Primitive: FxPrimitiveDef = {
  name: 'subtract',
  tier: 'pixel',
  category: 'combine',
  inputDomain: 'Sdf2D',
  outputDomain: 'Sdf2D',
  chainArgs: ['other'],
  chainArgDomains: ['Sdf2D'],
  params: [],
  glsl: `
float fx_prim_subtract(float a, float b) {
  return max(a, -b);
}
`,
  wgsl: `
fn fx_prim_subtract(a: f32, b: f32) -> f32 {
  return max(a, -b);
}
`,
  provenance: 'original',
};

export const smoothUnionSdf2Primitive: FxPrimitiveDef = {
  name: 'smoothUnion',
  tier: 'pixel',
  category: 'combine',
  inputDomain: 'Sdf2D',
  outputDomain: 'Sdf2D',
  chainArgs: ['other'],
  chainArgDomains: ['Sdf2D'],
  params: [{ name: 'k', type: 'f32', default: 0.08 }],
  glsl: `
float fx_prim_smoothUnion(float a, float b, float k) {
  float kk = max(k, 0.0001);
  float h = clamp(0.5 + 0.5 * (b - a) / kk, 0.0, 1.0);
  return mix(b, a, h) - kk * h * (1.0 - h);
}
`,
  wgsl: `
fn fx_prim_smoothUnion(a: f32, b: f32, k: f32) -> f32 {
  let kk = max(k, 0.0001);
  let h = clamp(0.5 + 0.5 * (b - a) / kk, 0.0, 1.0);
  return mix(b, a, h) - kk * h * (1.0 - h);
}
`,
  provenance: 'original',
};

export const shadePrimitive: FxPrimitiveDef = {
  name: 'shade',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'Sdf2D',
  outputDomain: 'V4Field2D',
  params: [
    { name: 'fill', type: 'vec4', default: [1.0, 1.0, 1.0, 1.0] },
    { name: 'stroke', type: 'vec4', default: [1.0, 1.0, 1.0, 1.0] },
    { name: 'strokeWidth', type: 'f32', default: 0.0 },
    { name: 'glow', type: 'f32', default: 0.0 },
    { name: 'smoothing', type: 'f32', default: 0.008 },
  ],
  glsl: `
vec4 fx_prim_shade(float d, vec2 uv, vec4 fill, vec4 stroke, float strokeWidth, float glow, float smoothing) {
  float e = max(smoothing, 0.0005);
  float fillMask = (1.0 - smoothstep(-e, e, d)) * clamp(fill.a, 0.0, 1.0);
  float sw = max(strokeWidth, 0.0);
  float strokeMask = sw > 0.0001
    ? (1.0 - smoothstep(sw * 0.5 - e, sw * 0.5 + e, abs(d))) * clamp(stroke.a, 0.0, 1.0)
    : 0.0;
  float glowMask = glow > 0.0001
    ? exp(-max(d, 0.0) / max(glow, 0.001)) * 0.65 * clamp(fill.a, 0.0, 1.0)
    : 0.0;
  vec3 rgb = fill.rgb * max(fillMask, glowMask);
  rgb = mix(rgb, stroke.rgb, strokeMask);
  float a = clamp(max(max(fillMask, strokeMask), glowMask), 0.0, 1.0);
  return vec4(clamp(rgb, vec3(0.0), vec3(1.0)), a);
}
`,
  wgsl: `
fn fx_prim_shade(d: f32, uv: vec2<f32>, fill: vec4<f32>, stroke: vec4<f32>, strokeWidth: f32, glow: f32, smoothing: f32) -> vec4<f32> {
  let e = max(smoothing, 0.0005);
  let fillMask = (1.0 - smoothstep(-e, e, d)) * clamp(fill.a, 0.0, 1.0);
  let sw = max(strokeWidth, 0.0);
  var strokeMask: f32 = 0.0;
  if (sw > 0.0001) {
    strokeMask = (1.0 - smoothstep(sw * 0.5 - e, sw * 0.5 + e, abs(d))) * clamp(stroke.a, 0.0, 1.0);
  }
  var glowMask: f32 = 0.0;
  if (glow > 0.0001) {
    glowMask = exp(-max(d, 0.0) / max(glow, 0.001)) * 0.65 * clamp(fill.a, 0.0, 1.0);
  }
  var rgb = fill.rgb * vec3<f32>(max(fillMask, glowMask));
  rgb = mix(rgb, stroke.rgb, vec3<f32>(strokeMask));
  let a = clamp(max(max(fillMask, strokeMask), glowMask), 0.0, 1.0);
  return vec4<f32>(clamp(rgb, vec3<f32>(0.0), vec3<f32>(1.0)), a);
}
`,
  provenance: 'original',
};

export const fillPrimitive: FxPrimitiveDef = {
  name: 'fill',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'Sdf2D',
  outputDomain: 'V4Field2D',
  params: [
    { name: 'color', type: 'vec4', default: [1.0, 1.0, 1.0, 1.0] },
    { name: 'smoothing', type: 'f32', default: 0.008 },
  ],
  glsl: `
vec4 fx_prim_fill(float d, vec2 uv, vec4 color, float smoothing) {
  float e = max(smoothing, 0.0005);
  float m = (1.0 - smoothstep(-e, e, d)) * clamp(color.a, 0.0, 1.0);
  return vec4(clamp(color.rgb * m, vec3(0.0), vec3(1.0)), m);
}
`,
  wgsl: `
fn fx_prim_fill(d: f32, uv: vec2<f32>, color: vec4<f32>, smoothing: f32) -> vec4<f32> {
  let e = max(smoothing, 0.0005);
  let m = (1.0 - smoothstep(-e, e, d)) * clamp(color.a, 0.0, 1.0);
  return vec4<f32>(clamp(color.rgb * vec3<f32>(m), vec3<f32>(0.0), vec3<f32>(1.0)), m);
}
`,
  provenance: 'original',
};

export const strokePrimitive: FxPrimitiveDef = {
  name: 'stroke',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'Sdf2D',
  outputDomain: 'V4Field2D',
  params: [
    { name: 'width', type: 'f32', default: 0.015 },
    { name: 'color', type: 'vec4', default: [1.0, 1.0, 1.0, 1.0] },
    { name: 'smoothing', type: 'f32', default: 0.008 },
  ],
  glsl: `
vec4 fx_prim_stroke(float d, vec2 uv, float width, vec4 color, float smoothing) {
  float e = max(smoothing, 0.0005);
  float hw = max(width, 0.0005) * 0.5;
  float m = (1.0 - smoothstep(hw - e, hw + e, abs(d))) * clamp(color.a, 0.0, 1.0);
  return vec4(clamp(color.rgb * m, vec3(0.0), vec3(1.0)), m);
}
`,
  wgsl: `
fn fx_prim_stroke(d: f32, uv: vec2<f32>, width: f32, color: vec4<f32>, smoothing: f32) -> vec4<f32> {
  let e = max(smoothing, 0.0005);
  let hw = max(width, 0.0005) * 0.5;
  let m = (1.0 - smoothstep(hw - e, hw + e, abs(d))) * clamp(color.a, 0.0, 1.0);
  return vec4<f32>(clamp(color.rgb * vec3<f32>(m), vec3<f32>(0.0), vec3<f32>(1.0)), m);
}
`,
  provenance: 'original',
};

export const SCENE2D_PRIMITIVES: readonly FxPrimitiveDef[] = [
  solidPrimitive,
  gradientPrimitive,
  heartbeatPrimitive,
  vnoisePrimitive,
  fbmPrimitive,
  heightmapNormalPrimitive,
  normalColorPrimitive,
  lambertPrimitive,
  circleSdfPrimitive,
  boxSdfPrimitive,
  roundedBoxSdfPrimitive,
  polygonSdfPrimitive,
  starSdfPrimitive,
  unionSdf2Primitive,
  subtractSdf2Primitive,
  smoothUnionSdf2Primitive,
  shadePrimitive,
  fillPrimitive,
  strokePrimitive,
];
