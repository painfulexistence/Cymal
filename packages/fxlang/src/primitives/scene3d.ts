import type { FxBridgeEmitContext, FxBridgeEmitResult, FxPrimitiveDef } from '../types';

// ---------------------------------------------------------------------------
// Sdf3D Sources: (vec3 p, ...) -> vec2(dist, matId)
// ---------------------------------------------------------------------------

export const torusSdfPrimitive: FxPrimitiveDef = {
  name: 'torusSdf',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf3D',
  params: [
    { name: 'majorR', type: 'f32', default: 0.1 },
    { name: 'minorR', type: 'f32', default: 0.075 },
    { name: 'matId', type: 'f32', default: 0.5 },
  ],
  glsl: `
vec2 fx_prim_torusSdf(vec3 p, float majorR, float minorR, float matId) {
  vec2 q = vec2(length(p.xz) - majorR, p.y);
  return vec2(length(q) - minorR, matId);
}
`,
  wgsl: `
fn fx_prim_torusSdf(p: vec3<f32>, majorR: f32, minorR: f32, matId: f32) -> vec2<f32> {
  let q = vec2<f32>(length(p.xz) - majorR, p.y);
  return vec2<f32>(length(q) - minorR, matId);
}
`,
  provenance: 'original',
};

export const boxFrameSdfPrimitive: FxPrimitiveDef = {
  name: 'boxFrameSdf',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf3D',
  params: [
    { name: 'size', type: 'f32', default: 0.1 },
    { name: 'thickness', type: 'f32', default: 0.025 },
    { name: 'matId', type: 'f32', default: 0.5 },
  ],
  glsl: `
vec2 fx_prim_boxFrameSdf(vec3 p, float size, float thickness, float matId) {
  vec3 d = abs(p) - vec3(max(size, 0.001));
  vec3 q = abs(d + thickness) - vec3(thickness);
  float d1 = length(max(vec3(d.x, q.y, q.z), vec3(0.0))) + min(max(d.x, max(q.y, q.z)), 0.0);
  float d2 = length(max(vec3(q.x, d.y, q.z), vec3(0.0))) + min(max(q.x, max(d.y, q.z)), 0.0);
  float d3 = length(max(vec3(q.x, q.y, d.z), vec3(0.0))) + min(max(q.x, max(q.y, d.z)), 0.0);
  return vec2(min(min(d1, d2), d3), matId);
}
`,
  wgsl: `
fn fx_prim_boxFrameSdf(p: vec3<f32>, size: f32, thickness: f32, matId: f32) -> vec2<f32> {
  let d = abs(p) - vec3<f32>(max(size, 0.001));
  let q = abs(d + vec3<f32>(thickness)) - vec3<f32>(thickness);
  let d1 = length(max(vec3<f32>(d.x, q.y, q.z), vec3<f32>(0.0))) + min(max(d.x, max(q.y, q.z)), 0.0);
  let d2 = length(max(vec3<f32>(q.x, d.y, q.z), vec3<f32>(0.0))) + min(max(q.x, max(d.y, q.z)), 0.0);
  let d3 = length(max(vec3<f32>(q.x, q.y, d.z), vec3<f32>(0.0))) + min(max(q.x, max(q.y, d.z)), 0.0);
  return vec2<f32>(min(min(d1, d2), d3), matId);
}
`,
  provenance: 'original',
};

export const sphereSdfPrimitive: FxPrimitiveDef = {
  name: 'sphereSdf',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf3D',
  params: [
    { name: 'radius', type: 'f32', default: 0.5 },
    { name: 'matId', type: 'f32', default: 1.5 },
  ],
  glsl: `
vec2 fx_prim_sphereSdf(vec3 p, float radius, float matId) {
  return vec2(length(p) - radius, matId);
}
`,
  wgsl: `
fn fx_prim_sphereSdf(p: vec3<f32>, radius: f32, matId: f32) -> vec2<f32> {
  return vec2<f32>(length(p) - radius, matId);
}
`,
  provenance: 'original',
};

export const octahedronSdfPrimitive: FxPrimitiveDef = {
  name: 'octahedronSdf',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf3D',
  params: [
    { name: 'size', type: 'f32', default: 0.5 },
    { name: 'matId', type: 'f32', default: 1.5 },
  ],
  glsl: `
vec2 fx_prim_octahedronSdf(vec3 p, float size, float matId) {
  vec3 ap = abs(p);
  float m = ap.x + ap.y + ap.z - size;
  vec3 q;
  if (3.0 * ap.x < m) q = ap.xyz;
  else if (3.0 * ap.y < m) q = ap.yzx;
  else if (3.0 * ap.z < m) q = ap.zxy;
  else return vec2(m * 0.57735027, matId);
  float k = clamp(0.5 * (q.z - q.y + size), 0.0, size);
  return vec2(length(vec3(q.x, q.y - size + k, q.z - k)), matId);
}
`,
  wgsl: `
fn fx_prim_octahedronSdf(p: vec3<f32>, size: f32, matId: f32) -> vec2<f32> {
  let ap = abs(p);
  let m = ap.x + ap.y + ap.z - size;
  var q: vec3<f32>;
  if (3.0 * ap.x < m) {
    q = ap.xyz;
  } else if (3.0 * ap.y < m) {
    q = ap.yzx;
  } else if (3.0 * ap.z < m) {
    q = ap.zxy;
  } else {
    return vec2<f32>(m * 0.57735027, matId);
  }
  let k = clamp(0.5 * (q.z - q.y + size), 0.0, size);
  return vec2<f32>(length(vec3<f32>(q.x, q.y - size + k, q.z - k)), matId);
}
`,
  provenance: 'original',
};

export const planeSdfPrimitive: FxPrimitiveDef = {
  name: 'planeSdf',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf3D',
  params: [
    { name: 'offsetY', type: 'f32', default: -5.0 },
    { name: 'matId', type: 'f32', default: 2.5 },
  ],
  glsl: `
vec2 fx_prim_planeSdf(vec3 p, float offsetY, float matId) {
  return vec2(abs(p.y - offsetY), matId);
}
`,
  wgsl: `
fn fx_prim_planeSdf(p: vec3<f32>, offsetY: f32, matId: f32) -> vec2<f32> {
  return vec2<f32>(abs(p.y - offsetY), matId);
}
`,
  provenance: 'original',
};

// ---------------------------------------------------------------------------
// Sdf3D Domain Ops: (vec3 p, ...) -> vec3
// ---------------------------------------------------------------------------

export const translateSdf3Primitive: FxPrimitiveDef = {
  name: 'translate',
  tier: 'pixel',
  category: 'coord',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  params: [
    { name: 'x', type: 'f32', default: 0.0 },
    { name: 'y', type: 'f32', default: 0.0 },
    { name: 'z', type: 'f32', default: 0.0 },
  ],
  glsl: `
vec3 fx_prim_translate(vec3 p, float x, float y, float z) {
  return p - vec3(x, y, z);
}
`,
  wgsl: `
fn fx_prim_translate(p: vec3<f32>, x: f32, y: f32, z: f32) -> vec3<f32> {
  return p - vec3<f32>(x, y, z);
}
`,
  provenance: 'original',
};

export const rotateSdf3Primitive: FxPrimitiveDef = {
  name: 'rotate',
  fnName: 'fx_prim_sdf3_rotate',
  tier: 'pixel',
  category: 'coord',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  params: [
    { name: 'rx', type: 'f32', default: 0.0 },
    { name: 'ry', type: 'f32', default: 0.0 },
    { name: 'rz', type: 'f32', default: 0.0 },
  ],
  glsl: `
vec3 fx_prim_sdf3_rotate(vec3 p, float rx, float ry, float rz) {
  vec3 q = p;
  float cx = cos(rx), sx = sin(rx);
  q = vec3(q.x, q.y * cx - q.z * sx, q.y * sx + q.z * cx);
  float cy = cos(ry), sy = sin(ry);
  q = vec3(q.x * cy + q.z * sy, q.y, -q.x * sy + q.z * cy);
  float cz = cos(rz), sz = sin(rz);
  return vec3(q.x * cz - q.y * sz, q.x * sz + q.y * cz, q.z);
}
`,
  wgsl: `
fn fx_prim_sdf3_rotate(p: vec3<f32>, rx: f32, ry: f32, rz: f32) -> vec3<f32> {
  var q = p;
  let cx = cos(rx); let sx = sin(rx);
  q = vec3<f32>(q.x, q.y * cx - q.z * sx, q.y * sx + q.z * cx);
  let cy = cos(ry); let sy = sin(ry);
  q = vec3<f32>(q.x * cy + q.z * sy, q.y, -q.x * sy + q.z * cy);
  let cz = cos(rz); let sz = sin(rz);
  return vec3<f32>(q.x * cz - q.y * sz, q.x * sz + q.y * cz, q.z);
}
`,
  provenance: 'original',
};

export const scrollZSdf3Primitive: FxPrimitiveDef = {
  name: 'scrollZ',
  tier: 'pixel',
  category: 'coord',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  params: [{ name: 'speed', type: 'f32', default: 0.5 }],
  glsl: `
vec3 fx_prim_scrollZ(vec3 p, float speed) {
  return vec3(p.x, p.y, p.z - speed * fx_time);
}
`,
  wgsl: `
fn fx_prim_scrollZ(p: vec3<f32>, speed: f32) -> vec3<f32> {
  return vec3<f32>(p.x, p.y, p.z - speed * fxUniforms.fx_time);
}
`,
  provenance: 'original',
};

export const repeatSdf3Primitive: FxPrimitiveDef = {
  name: 'repeat',
  tier: 'pixel',
  category: 'coord',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  params: [{ name: 'cellSize', type: 'f32', default: 1.0 }],
  glsl: `
vec3 fx_prim_repeat(vec3 p, float cellSize) {
  float c = max(cellSize, 0.001);
  return fract(p / c) * c - vec3(0.5 * c);
}
`,
  wgsl: `
fn fx_prim_repeat(p: vec3<f32>, cellSize: f32) -> vec3<f32> {
  let c = max(cellSize, 0.001);
  return fract(p / vec3<f32>(c)) * vec3<f32>(c) - vec3<f32>(0.5 * c);
}
`,
  provenance: 'original',
};

export const twistSdf3Primitive: FxPrimitiveDef = {
  name: 'twist',
  tier: 'pixel',
  category: 'coord',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  params: [{ name: 'amount', type: 'f32', default: 0.22 }],
  glsl: `
vec3 fx_prim_twist(vec3 p, float amount) {
  float a = length(p) * amount;
  float ca = cos(a);
  float sa = sin(a);
  return vec3(p.x * ca - p.y * sa, p.x * sa + p.y * ca, p.z);
}
`,
  wgsl: `
fn fx_prim_twist(p: vec3<f32>, amount: f32) -> vec3<f32> {
  let a = length(p) * amount;
  let ca = cos(a);
  let sa = sin(a);
  return vec3<f32>(p.x * ca - p.y * sa, p.x * sa + p.y * ca, p.z);
}
`,
  provenance: 'original',
};

export const waveYSdf3Primitive: FxPrimitiveDef = {
  name: 'waveY',
  tier: 'pixel',
  category: 'coord',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  params: [
    { name: 'freq', type: 'f32', default: 2.2 },
    { name: 'amp', type: 'f32', default: 0.015 },
    { name: 'phase', type: 'f32', default: 0.0 },
  ],
  glsl: `
vec3 fx_prim_waveY(vec3 p, float freq, float amp, float phase) {
  return vec3(p.x, p.y + sin(freq * length(p) + phase) * amp, p.z);
}
`,
  wgsl: `
fn fx_prim_waveY(p: vec3<f32>, freq: f32, amp: f32, phase: f32) -> vec3<f32> {
  return vec3<f32>(p.x, p.y + sin(freq * length(p) + phase) * amp, p.z);
}
`,
  provenance: 'original',
};

// ---------------------------------------------------------------------------
// Sdf3D CSG Ops: (vec2 a, vec2 b, ...) -> vec2(dist, matId)
// ---------------------------------------------------------------------------

export const unionSdf3Primitive: FxPrimitiveDef = {
  name: 'union',
  fnName: 'fx_prim_sdf3_union',
  tier: 'pixel',
  category: 'combine',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  chainArgs: ['other'],
  chainArgDomains: ['Sdf3D'],
  params: [],
  glsl: `
vec2 fx_prim_sdf3_union(vec2 a, vec2 b) {
  return a.x < b.x ? a : b;
}
`,
  wgsl: `
fn fx_prim_sdf3_union(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
  if (a.x < b.x) {
    return a;
  }
  return b;
}
`,
  provenance: 'original',
};

export const smoothUnionSdf3Primitive: FxPrimitiveDef = {
  name: 'smoothUnion',
  fnName: 'fx_prim_sdf3_smoothUnion',
  tier: 'pixel',
  category: 'combine',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  chainArgs: ['other'],
  chainArgDomains: ['Sdf3D'],
  params: [{ name: 'k', type: 'f32', default: 0.15 }],
  glsl: `
vec2 fx_prim_sdf3_smoothUnion(vec2 a, vec2 b, float k) {
  float kk = max(k, 0.0001);
  float h = clamp(0.5 + 0.5 * (b.x - a.x) / kk, 0.0, 1.0);
  float d = mix(b.x, a.x, h) - kk * h * (1.0 - h);
  float mat = h > 0.5 ? a.y : b.y;
  return vec2(d, mat);
}
`,
  wgsl: `
fn fx_prim_sdf3_smoothUnion(a: vec2<f32>, b: vec2<f32>, k: f32) -> vec2<f32> {
  let kk = max(k, 0.0001);
  let h = clamp(0.5 + 0.5 * (b.x - a.x) / kk, 0.0, 1.0);
  let d = mix(b.x, a.x, h) - kk * h * (1.0 - h);
  var mat = b.y;
  if (h > 0.5) {
    mat = a.y;
  }
  return vec2<f32>(d, mat);
}
`,
  provenance: 'original',
};

export const subtractSdf3Primitive: FxPrimitiveDef = {
  name: 'subtract',
  fnName: 'fx_prim_sdf3_subtract',
  tier: 'pixel',
  category: 'combine',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  chainArgs: ['other'],
  chainArgDomains: ['Sdf3D'],
  params: [],
  glsl: `
vec2 fx_prim_sdf3_subtract(vec2 a, vec2 b) {
  float negB = -b.x;
  return negB > a.x ? vec2(negB, b.y) : a;
}
`,
  wgsl: `
fn fx_prim_sdf3_subtract(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
  let negB = -b.x;
  if (negB > a.x) {
    return vec2<f32>(negB, b.y);
  }
  return a;
}
`,
  provenance: 'original',
};

export const intersectSdf3Primitive: FxPrimitiveDef = {
  name: 'intersect',
  fnName: 'fx_prim_sdf3_intersect',
  tier: 'pixel',
  category: 'combine',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  chainArgs: ['other'],
  chainArgDomains: ['Sdf3D'],
  params: [],
  glsl: `
vec2 fx_prim_sdf3_intersect(vec2 a, vec2 b) {
  return a.x > b.x ? a : b;
}
`,
  wgsl: `
fn fx_prim_sdf3_intersect(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
  if (a.x > b.x) {
    return a;
  }
  return b;
}
`,
  provenance: 'original',
};

// ---------------------------------------------------------------------------
// SField2D -> Color2D Palette Bridge
// ---------------------------------------------------------------------------

export const paletteSField2Primitive: FxPrimitiveDef = {
  name: 'palette',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'SField2D',
  outputDomain: 'V4Field2D',
  params: [
    {
      name: 'preset',
      type: 'f32',
      default: 0.0,
      structural: true,
      enumValues: ['pastel', 'timeTravel', 'donut'],
    },
  ],
  glsl: `
vec4 fx_prim_palette(float v, vec2 uv, float preset) {
  vec3 a = preset < 0.5 ? vec3(0.420, 0.696, 0.625) : (preset < 1.5 ? vec3(0.288, 0.303, 0.466) : vec3(0.746, 0.815, 0.846));
  vec3 b = preset < 0.5 ? vec3(0.791, 0.182, 0.271) : (preset < 1.5 ? vec3(0.806, 0.664, 0.998) : vec3(0.195, 0.283, 0.187));
  vec3 c = preset < 0.5 ? vec3(0.368, 0.650, 0.103) : (preset < 1.5 ? vec3(1.253, 0.992, 1.569) : vec3(1.093, 1.417, 1.405));
  vec3 d = preset < 0.5 ? vec3(0.913, 3.624, 0.320) : (preset < 1.5 ? vec3(3.379, 3.574, 3.026) : vec3(5.435, 2.400, 5.741));
  vec3 rgb = a + b * cos(6.2831853 * (c * v + d));
  return vec4(clamp(rgb, vec3(0.0), vec3(1.0)), 1.0);
}
`,
  wgsl: `
fn fx_prim_palette(v: f32, uv: vec2<f32>, preset: f32) -> vec4<f32> {
  var a: vec3<f32>;
  var b: vec3<f32>;
  var c: vec3<f32>;
  var d: vec3<f32>;
  if (preset < 0.5) {
    a = vec3<f32>(0.420, 0.696, 0.625);
    b = vec3<f32>(0.791, 0.182, 0.271);
    c = vec3<f32>(0.368, 0.650, 0.103);
    d = vec3<f32>(0.913, 3.624, 0.320);
  } else if (preset < 1.5) {
    a = vec3<f32>(0.288, 0.303, 0.466);
    b = vec3<f32>(0.806, 0.664, 0.998);
    c = vec3<f32>(1.253, 0.992, 1.569);
    d = vec3<f32>(3.379, 3.574, 3.026);
  } else {
    a = vec3<f32>(0.746, 0.815, 0.846);
    b = vec3<f32>(0.195, 0.283, 0.187);
    c = vec3<f32>(1.093, 1.417, 1.405);
    d = vec3<f32>(5.435, 2.400, 5.741);
  }
  let rgb = a + b * cos(vec3<f32>(6.2831853) * (c * vec3<f32>(v) + d));
  return vec4<f32>(clamp(rgb, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
`,
  provenance: 'original',
};

// ---------------------------------------------------------------------------
// Sdf3D -> Color2D Renderer Bridge: .sphereMarch() / .march()
// ---------------------------------------------------------------------------

function emitSphereMarchBridge({
  id,
  upstreamFn,
  uvGlsl,
  uvWgsl,
  glslParams,
  wgslParams,
}: FxBridgeEmitContext): FxBridgeEmitResult {
  const normFn = `fx_sdf_normal_${id}`;
  const palFn = `fx_march_palette_${id}`;
  const marchFn = `fx_sphere_march_${id}`;
  const [maxStepsG, maxDistG, epsG, fogG, acidFreqG, paletteG, skyColorG, stepScaleG] = glslParams;
  const [maxStepsW, maxDistW, epsW, fogW, acidFreqW, paletteW, skyColorW, stepScaleW] = wgslParams;

  return {
    glslHelper: `
vec3 ${normFn}(vec3 p) {
  vec2 e = vec2(0.01, 0.0);
  return normalize(vec3(
    ${upstreamFn}(p + e.xyy).x - ${upstreamFn}(p - e.xyy).x,
    ${upstreamFn}(p + e.yxy).x - ${upstreamFn}(p - e.yxy).x,
    ${upstreamFn}(p + e.yyx).x - ${upstreamFn}(p - e.yyx).x
  ));
}

vec3 ${palFn}(float t, float mode) {
  if (mode > 2.5) return vec3(0.0);
  vec3 a = mode < 0.5 ? vec3(0.288, 0.303, 0.466) : (mode < 1.5 ? vec3(0.746, 0.815, 0.846) : vec3(0.420, 0.696, 0.625));
  vec3 b = mode < 0.5 ? vec3(0.806, 0.664, 0.998) : (mode < 1.5 ? vec3(0.195, 0.283, 0.187) : vec3(0.791, 0.182, 0.271));
  vec3 c = mode < 0.5 ? vec3(1.253, 0.992, 1.569) : (mode < 1.5 ? vec3(1.093, 1.417, 1.405) : vec3(0.368, 0.650, 0.103));
  vec3 d = mode < 0.5 ? vec3(3.379, 3.574, 3.026) : (mode < 1.5 ? vec3(5.435, 2.400, 5.741) : vec3(0.913, 3.624, 0.320));
  return a + b * cos(6.2831853 * (c * t + d));
}

vec4 ${marchFn}(vec2 uv, float maxSteps, float maxDist, float eps, float fog, float acidFreq, float paletteMode, vec4 skyColor, float stepScale) {
  vec2 res = max(fx_resolution, vec2(1.0));
  float aspect = res.x / res.y;
  vec2 pUv = vec2(uv.x - 0.5, 0.5 - uv.y) * vec2(aspect, 1.0);
  vec3 ro = vec3(0.0, 0.0, 0.0);
  vec3 rd = normalize(vec3(pUv, 1.5));
  vec3 lightPos = vec3(0.0, 2.0, 10.5);
  vec3 lightColor = vec3(0.5, 0.5, 0.5);
  float dist = 0.1;
  float matId = 0.0;
  vec3 hitPos = ro;
  int steps = clamp(int(floor(maxSteps + 0.5)), 1, 256);
  for (int i = 0; i < 256; i++) {
    if (i >= steps) break;
    vec3 p = ro + rd * dist;
    vec2 hit = ${upstreamFn}(p);
    dist += hit.x * clamp(stepScale, 0.05, 1.0);
    matId = hit.y;
    hitPos = p;
    if (hit.x <= eps || dist > maxDist) break;
  }
  vec3 col = skyColor.rgb;
  if (dist <= maxDist) {
    vec3 norm = ${normFn}(hitPos);
    vec3 lightDir = normalize(lightPos - hitPos);
    float diff = dist / max(maxDist, 0.001);
    float spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
    float fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
    vec3 baseTint = matId > 2.0 ? vec3(0.3, 0.6, 0.4) : (matId > 1.0 ? vec3(0.8, 0.3, 0.6) : vec3(1.0, 0.8, 0.5));
    col = (diff * baseTint + pow(spec, 10.0) * fresnel) * lightColor;
    float palGain = paletteMode < 0.5 ? 0.5 : (paletteMode < 1.5 ? 0.75 : 0.6);
    col += ${palFn}(dist * acidFreq, paletteMode) * palGain;
  }
  col = mix(col, skyColor.rgb, 1.0 - exp(-max(fog, 0.0) * dist * dist * dist));
  col = pow(max(col, vec3(0.0)), vec3(0.4545));
  return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
}
`,
    wgslHelper: `
fn ${normFn}(p: vec3<f32>) -> vec3<f32> {
  let e = vec2<f32>(0.01, 0.0);
  return normalize(vec3<f32>(
    ${upstreamFn}(p + e.xyy).x - ${upstreamFn}(p - e.xyy).x,
    ${upstreamFn}(p + e.yxy).x - ${upstreamFn}(p - e.yxy).x,
    ${upstreamFn}(p + e.yyx).x - ${upstreamFn}(p - e.yyx).x
  ));
}

fn ${palFn}(t: f32, mode: f32) -> vec3<f32> {
  if (mode > 2.5) {
    return vec3<f32>(0.0);
  }
  var a: vec3<f32>;
  var b: vec3<f32>;
  var c: vec3<f32>;
  var d: vec3<f32>;
  if (mode < 0.5) {
    a = vec3<f32>(0.288, 0.303, 0.466);
    b = vec3<f32>(0.806, 0.664, 0.998);
    c = vec3<f32>(1.253, 0.992, 1.569);
    d = vec3<f32>(3.379, 3.574, 3.026);
  } else if (mode < 1.5) {
    a = vec3<f32>(0.746, 0.815, 0.846);
    b = vec3<f32>(0.195, 0.283, 0.187);
    c = vec3<f32>(1.093, 1.417, 1.405);
    d = vec3<f32>(5.435, 2.400, 5.741);
  } else {
    a = vec3<f32>(0.420, 0.696, 0.625);
    b = vec3<f32>(0.791, 0.182, 0.271);
    c = vec3<f32>(0.368, 0.650, 0.103);
    d = vec3<f32>(0.913, 3.624, 0.320);
  }
  return a + b * cos(vec3<f32>(6.2831853) * (c * vec3<f32>(t) + d));
}

fn ${marchFn}(uv: vec2<f32>, maxSteps: f32, maxDist: f32, eps: f32, fog: f32, acidFreq: f32, paletteMode: f32, skyColor: vec4<f32>, stepScale: f32) -> vec4<f32> {
  let res = max(fxUniforms.fx_resolution, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let pUv = vec2<f32>(uv.x - 0.5, 0.5 - uv.y) * vec2<f32>(aspect, 1.0);
  let ro = vec3<f32>(0.0, 0.0, 0.0);
  let rd = normalize(vec3<f32>(pUv, 1.5));
  let lightPos = vec3<f32>(0.0, 2.0, 10.5);
  let lightColor = vec3<f32>(0.5, 0.5, 0.5);
  var dist: f32 = 0.1;
  var matId: f32 = 0.0;
  var hitPos = ro;
  let steps: i32 = clamp(i32(floor(maxSteps + 0.5)), 1, 256);
  for (var i: i32 = 0; i < 256; i = i + 1) {
    if (i >= steps) { break; }
    let p = ro + rd * vec3<f32>(dist);
    let hit = ${upstreamFn}(p);
    dist = dist + hit.x * clamp(stepScale, 0.05, 1.0);
    matId = hit.y;
    hitPos = p;
    if (hit.x <= eps || dist > maxDist) { break; }
  }
  var col = skyColor.rgb;
  if (dist <= maxDist) {
    let norm = ${normFn}(hitPos);
    let lightDir = normalize(lightPos - hitPos);
    let diff = dist / max(maxDist, 0.001);
    let spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
    let fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
    var baseTint = vec3<f32>(1.0, 0.8, 0.5);
    if (matId > 2.0) {
      baseTint = vec3<f32>(0.3, 0.6, 0.4);
    } else if (matId > 1.0) {
      baseTint = vec3<f32>(0.8, 0.3, 0.6);
    }
    col = (vec3<f32>(diff) * baseTint + vec3<f32>(pow(spec, 10.0) * fresnel)) * lightColor;
    var palGain: f32 = 0.6;
    if (paletteMode < 0.5) {
      palGain = 0.5;
    } else if (paletteMode < 1.5) {
      palGain = 0.75;
    }
    col = col + ${palFn}(dist * acidFreq, paletteMode) * vec3<f32>(palGain);
  }
  col = mix(col, skyColor.rgb, vec3<f32>(1.0 - exp(-max(fog, 0.0) * dist * dist * dist)));
  col = pow(max(col, vec3<f32>(0.0)), vec3<f32>(0.4545));
  return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
`,
    glslExpr: `${marchFn}(${uvGlsl}, ${maxStepsG}, ${maxDistG}, ${epsG}, ${fogG}, ${acidFreqG}, ${paletteG}, ${skyColorG}, ${stepScaleG})`,
    wgslExpr: `${marchFn}(${uvWgsl}, ${maxStepsW}, ${maxDistW}, ${epsW}, ${fogW}, ${acidFreqW}, ${paletteW}, ${skyColorW}, ${stepScaleW})`,
  };
}

const SPHERE_MARCH_PARAMS = [
  { name: 'maxSteps', type: 'f32' as const, default: 96.0, structural: true },
  { name: 'maxDist', type: 'f32' as const, default: 80.0 },
  { name: 'eps', type: 'f32' as const, default: 0.002 },
  { name: 'fog', type: 'f32' as const, default: 0.0001 },
  { name: 'acidFreq', type: 'f32' as const, default: 100.0 },
  {
    name: 'palette',
    type: 'f32' as const,
    default: 0.0,
    structural: true,
    enumValues: ['timeTravel', 'donut', 'pastel', 'none'] as const,
  },
  { name: 'skyColor', type: 'vec4' as const, default: [0.835, 1.0, 1.0, 1.0] },
  // < 1 for SDFs that are no longer Lipschitz-1 (after .displace() / .warp()), so the march does not overstep.
  { name: 'stepScale', type: 'f32' as const, default: 1.0 },
];

export const sphereMarchPrimitive: FxPrimitiveDef = {
  name: 'sphereMarch',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'Sdf3D',
  outputDomain: 'V4Field2D',
  hoistUpstream: true,
  params: SPHERE_MARCH_PARAMS,
  emitBridge: emitSphereMarchBridge,
  provenance: 'original',
};

/** Shorthand alias for `.sphereMarch()` on `Sdf3D`. */
export const marchPrimitive: FxPrimitiveDef = {
  name: 'march',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'Sdf3D',
  outputDomain: 'V4Field2D',
  hoistUpstream: true,
  params: SPHERE_MARCH_PARAMS,
  emitBridge: emitSphereMarchBridge,
  provenance: 'original',
};

// ---------------------------------------------------------------------------
// SField2D -> Color2D Heightfield Terrain Bridge: .heightMarch()
// ---------------------------------------------------------------------------

export const heightMarchPrimitive: FxPrimitiveDef = {
  name: 'heightMarch',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'SField2D',
  outputDomain: 'V4Field2D',
  hoistUpstream: true,
  params: [
    { name: 'maxSteps', type: 'f32', default: 72.0, structural: true },
    { name: 'maxDist', type: 'f32', default: 75.0 },
    { name: 'stepScale', type: 'f32', default: 0.48 },
    { name: 'speed', type: 'f32', default: 5.0 },
    { name: 'altitude', type: 'f32', default: 5.6 },
    { name: 'fog', type: 'f32', default: 0.00022 },
    { name: 'heightScale', type: 'f32', default: 3.2 },
  ],
  emitBridge({ id, upstreamFn, uvGlsl, uvWgsl, glslParams, wgslParams }) {
    const normFn = `fx_height_normal_${id}`;
    const palFn = `fx_height_palette_${id}`;
    const marchFn = `fx_height_march_${id}`;
    const [maxStepsG, maxDistG, stepScaleG, speedG, altitudeG, fogG, heightScaleG] = glslParams;
    const [maxStepsW, maxDistW, stepScaleW, speedW, altitudeW, fogW, heightScaleW] = wgslParams;

    return {
      glslHelper: `
vec3 ${palFn}(float t) {
  vec3 a = vec3(0.420, 0.696, 0.625);
  vec3 b = vec3(0.791, 0.182, 0.271);
  vec3 c = vec3(0.368, 0.650, 0.103);
  vec3 d = vec3(0.913, 3.624, 0.320);
  return a + b * cos(6.2831853 * (c * t + d));
}

vec3 ${normFn}(vec3 p, float heightScale) {
  float e = 0.025;
  float hx = (${upstreamFn}((p.xz + vec2(e, 0.0)) * 0.08) - ${upstreamFn}((p.xz - vec2(e, 0.0)) * 0.08)) * heightScale;
  float hz = (${upstreamFn}((p.xz + vec2(0.0, e)) * 0.08) - ${upstreamFn}((p.xz - vec2(0.0, e)) * 0.08)) * heightScale;
  return normalize(vec3(-hx, 2.0 * e, -hz));
}

vec4 ${marchFn}(vec2 uv, float maxSteps, float maxDist, float stepScale, float speed, float altitude, float fog, float heightScale) {
  vec2 res = max(fx_resolution, vec2(1.0));
  float aspect = res.x / res.y;
  vec2 pUv = vec2(uv.x - 0.5, 0.5 - uv.y) * vec2(aspect, 1.0);
  float zTravel = fx_time * speed;
  vec3 ro = vec3(0.0, altitude + sin(fx_time * 0.18) * 0.65, zTravel);
  vec3 lookAt = vec3(0.0, 0.0, zTravel + 20.0);
  vec3 forward = normalize(lookAt - ro);
  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
  vec3 up = normalize(cross(right, forward));
  vec3 localRd = normalize(vec3(pUv, 1.5));
  vec3 rd = right * localRd.x + up * localRd.y + forward * localRd.z;
  vec3 lightPos = vec3(0.0, 10.0, zTravel + 10.5);
  vec3 skyColor = ${palFn}(${upstreamFn}(pUv * 0.5 + vec2(0.0, fx_time * 0.03)));
  float dist = 0.2;
  bool hit = false;
  int steps = clamp(int(floor(maxSteps + 0.5)), 1, 256);
  for (int i = 0; i < 256; i++) {
    if (i >= steps) break;
    vec3 p = ro + rd * dist;
    float h = 0.2 + ${upstreamFn}(p.xz * 0.08) * heightScale;
    float d = p.y - h;
    if (d <= 0.015) {
      hit = true;
      break;
    }
    dist += max(0.08, d * clamp(stepScale, 0.1, 1.0));
    if (dist > maxDist) break;
  }
  vec3 col = skyColor;
  if (hit) {
    vec3 pos = ro + rd * dist;
    vec3 norm = ${normFn}(pos, heightScale);
    vec3 lightDir = normalize(lightPos - pos);
    float diff = clamp(dot(lightDir, norm), 0.0, 1.0);
    float spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
    float fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
    col = (diff * vec3(0.3, 0.6, 0.4) + pow(spec, 10.0) * fresnel) * 0.5;
    col += vec3(fresnel * 0.4);
    col += ${palFn}(${upstreamFn}(pos.xz * 0.032) * dist * 0.25) * 0.72;
  }
  col = mix(col, skyColor, 1.0 - exp(-max(fog, 0.0) * dist * dist * dist));
  return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
}
`,
      wgslHelper: `
fn ${palFn}(t: f32) -> vec3<f32> {
  let a = vec3<f32>(0.420, 0.696, 0.625);
  let b = vec3<f32>(0.791, 0.182, 0.271);
  let c = vec3<f32>(0.368, 0.650, 0.103);
  let d = vec3<f32>(0.913, 3.624, 0.320);
  return a + b * cos(vec3<f32>(6.2831853) * (c * vec3<f32>(t) + d));
}

fn ${normFn}(p: vec3<f32>, heightScale: f32) -> vec3<f32> {
  let e: f32 = 0.025;
  let hx = (${upstreamFn}((p.xz + vec2<f32>(e, 0.0)) * vec2<f32>(0.08)) - ${upstreamFn}((p.xz - vec2<f32>(e, 0.0)) * vec2<f32>(0.08))) * heightScale;
  let hz = (${upstreamFn}((p.xz + vec2<f32>(0.0, e)) * vec2<f32>(0.08)) - ${upstreamFn}((p.xz - vec2<f32>(0.0, e)) * vec2<f32>(0.08))) * heightScale;
  return normalize(vec3<f32>(-hx, 2.0 * e, -hz));
}

fn ${marchFn}(uv: vec2<f32>, maxSteps: f32, maxDist: f32, stepScale: f32, speed: f32, altitude: f32, fog: f32, heightScale: f32) -> vec4<f32> {
  let res = max(fxUniforms.fx_resolution, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let pUv = vec2<f32>(uv.x - 0.5, 0.5 - uv.y) * vec2<f32>(aspect, 1.0);
  let zTravel = fxUniforms.fx_time * speed;
  let ro = vec3<f32>(0.0, altitude + sin(fxUniforms.fx_time * 0.18) * 0.65, zTravel);
  let lookAt = vec3<f32>(0.0, 0.0, zTravel + 20.0);
  let forward = normalize(lookAt - ro);
  let right = normalize(cross(forward, vec3<f32>(0.0, 1.0, 0.0)));
  let up = normalize(cross(right, forward));
  let localRd = normalize(vec3<f32>(pUv, 1.5));
  let rd = right * vec3<f32>(localRd.x) + up * vec3<f32>(localRd.y) + forward * vec3<f32>(localRd.z);
  let lightPos = vec3<f32>(0.0, 10.0, zTravel + 10.5);
  let skyColor = ${palFn}(${upstreamFn}(pUv * vec2<f32>(0.5) + vec2<f32>(0.0, fxUniforms.fx_time * 0.03)));
  var dist: f32 = 0.2;
  var hit: bool = false;
  let steps: i32 = clamp(i32(floor(maxSteps + 0.5)), 1, 256);
  for (var i: i32 = 0; i < 256; i = i + 1) {
    if (i >= steps) { break; }
    let p = ro + rd * vec3<f32>(dist);
    let h = 0.2 + ${upstreamFn}(p.xz * vec2<f32>(0.08)) * heightScale;
    let d = p.y - h;
    if (d <= 0.015) {
      hit = true;
      break;
    }
    dist = dist + max(0.08, d * clamp(stepScale, 0.1, 1.0));
    if (dist > maxDist) { break; }
  }
  var col = skyColor;
  if (hit) {
    let pos = ro + rd * vec3<f32>(dist);
    let norm = ${normFn}(pos, heightScale);
    let lightDir = normalize(lightPos - pos);
    let diff = clamp(dot(lightDir, norm), 0.0, 1.0);
    let spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
    let fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
    col = (vec3<f32>(diff) * vec3<f32>(0.3, 0.6, 0.4) + vec3<f32>(pow(spec, 10.0) * fresnel)) * vec3<f32>(0.5);
    col = col + vec3<f32>(fresnel * 0.4);
    col = col + ${palFn}(${upstreamFn}(pos.xz * vec2<f32>(0.032)) * dist * 0.25) * vec3<f32>(0.72);
  }
  col = mix(col, skyColor, vec3<f32>(1.0 - exp(-max(fog, 0.0) * dist * dist * dist)));
  return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
`,
      glslExpr: `${marchFn}(${uvGlsl}, ${maxStepsG}, ${maxDistG}, ${stepScaleG}, ${speedG}, ${altitudeG}, ${fogG}, ${heightScaleG})`,
      wgslExpr: `${marchFn}(${uvWgsl}, ${maxStepsW}, ${maxDistW}, ${stepScaleW}, ${speedW}, ${altitudeW}, ${fogW}, ${heightScaleW})`,
    };
  },
  provenance: 'original',
};

export const SCENE3D_PRIMITIVES: readonly FxPrimitiveDef[] = [
  torusSdfPrimitive,
  boxFrameSdfPrimitive,
  sphereSdfPrimitive,
  octahedronSdfPrimitive,
  planeSdfPrimitive,
  translateSdf3Primitive,
  rotateSdf3Primitive,
  scrollZSdf3Primitive,
  repeatSdf3Primitive,
  twistSdf3Primitive,
  waveYSdf3Primitive,
  unionSdf3Primitive,
  smoothUnionSdf3Primitive,
  subtractSdf3Primitive,
  intersectSdf3Primitive,
  paletteSField2Primitive,
  sphereMarchPrimitive,
  marchPrimitive,
  heightMarchPrimitive,
];
