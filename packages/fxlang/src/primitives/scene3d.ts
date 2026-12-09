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

/**
 * Twist about an axis: the two other coordinates rotate `amount` radians per unit along it.
 * `axis`: 'x' | 'y' | 'z' (default 'y'). Logic in `slang/twist.slang`.
 */
export const twistSdf3Primitive: FxPrimitiveDef = {
  name: 'twist',
  tier: 'pixel',
  category: 'coord',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  params: [
    { name: 'amount', type: 'f32', default: 0.5 },
    { name: 'axis', type: 'f32', default: 1.0, structural: true, enumValues: ['x', 'y', 'z'] },
  ],
  glsl: '',
  provenance: 'original',
};

/**
 * Swirl: rotate x/y (about the view axis) `amount` radians per unit of distance from the origin, so
 * repeated geometry coils into a vortex. A radial shortcut for `.twist()`. Logic in `slang/swirl.slang`.
 */
export const swirlSdf3Primitive: FxPrimitiveDef = {
  name: 'swirl',
  tier: 'pixel',
  category: 'coord',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  params: [{ name: 'amount', type: 'f32', default: 0.2 }],
  glsl: '',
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
  const marchFn = `fx_sphere_march_${id}`;
  const args = (uv: string, ps: readonly string[]) => `${marchFn}(${[uv, ...ps].join(', ')})`;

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

vec4 ${marchFn}(vec2 uv, float maxSteps, float maxDist, float eps, float fog, float acidFreq, vec4 skyColor, float stepScale,
    vec4 palA, vec4 palB, vec4 palC, vec4 palD, float palGain, vec4 lightPos, vec4 lightColor,
    vec4 matA, vec4 matB, vec4 matC, float ambient, float depthShade) {
  vec2 res = max(fx_resolution, vec2(1.0));
  float aspect = res.x / res.y;
  vec2 pUv = vec2(uv.x - 0.5, 0.5 - uv.y) * vec2(aspect, 1.0);
  vec3 ro = vec3(0.0, 0.0, 0.0);
  vec3 rd = normalize(vec3(pUv, 1.5));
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
    vec3 lightDir = normalize(lightPos.xyz - hitPos);
    float lambert = clamp(dot(norm, lightDir), 0.0, 1.0);
    float diff = mix(ambient + (1.0 - ambient) * lambert, dist / max(maxDist, 0.001), clamp(depthShade, 0.0, 1.0));
    float spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
    float fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
    vec3 tint = matId > 2.0 ? matC.rgb : (matId > 1.0 ? matB.rgb : matA.rgb);
    col = (diff * tint + pow(spec, 10.0) * fresnel) * lightColor.rgb;
    col += (palA.rgb + palB.rgb * cos(6.2831853 * (palC.rgb * (dist * acidFreq) + palD.rgb))) * palGain;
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

fn ${marchFn}(uv: vec2<f32>, maxSteps: f32, maxDist: f32, eps: f32, fog: f32, acidFreq: f32, skyColor: vec4<f32>, stepScale: f32,
    palA: vec4<f32>, palB: vec4<f32>, palC: vec4<f32>, palD: vec4<f32>, palGain: f32, lightPos: vec4<f32>, lightColor: vec4<f32>,
    matA: vec4<f32>, matB: vec4<f32>, matC: vec4<f32>, ambient: f32, depthShade: f32) -> vec4<f32> {
  let res = max(fxUniforms.fx_resolution, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let pUv = vec2<f32>(uv.x - 0.5, 0.5 - uv.y) * vec2<f32>(aspect, 1.0);
  let ro = vec3<f32>(0.0, 0.0, 0.0);
  let rd = normalize(vec3<f32>(pUv, 1.5));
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
    let lightDir = normalize(lightPos.xyz - hitPos);
    let lambert = clamp(dot(norm, lightDir), 0.0, 1.0);
    let diff = mix(ambient + (1.0 - ambient) * lambert, dist / max(maxDist, 0.001), clamp(depthShade, 0.0, 1.0));
    let spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
    let fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
    var tint = matA.rgb;
    if (matId > 2.0) {
      tint = matC.rgb;
    } else if (matId > 1.0) {
      tint = matB.rgb;
    }
    col = (vec3<f32>(diff) * tint + vec3<f32>(pow(spec, 10.0) * fresnel)) * lightColor.rgb;
    col = col + (palA.rgb + palB.rgb * cos(vec3<f32>(6.2831853) * (palC.rgb * vec3<f32>(dist * acidFreq) + palD.rgb))) * vec3<f32>(palGain);
  }
  col = mix(col, skyColor.rgb, vec3<f32>(1.0 - exp(-max(fog, 0.0) * dist * dist * dist)));
  col = pow(max(col, vec3<f32>(0.0)), vec3<f32>(0.4545));
  return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
`,
    glslExpr: args(uvGlsl, glslParams),
    wgslExpr: args(uvWgsl, wgslParams),
  };
}

/** Default cosine-palette coefficients (the textbook rainbow); `.a` is unused. */
const PALETTE_DEFAULTS = {
  a: [0.5, 0.5, 0.5, 1.0],
  b: [0.5, 0.5, 0.5, 1.0],
  c: [1.0, 1.0, 1.0, 1.0],
  d: [0.0, 0.33, 0.67, 1.0],
};

/**
 * Lighting: `(diffuse * material + spec) * lightColor`, where `diffuse` blends Lambert (with `ambient`)
 * toward hit distance / maxDist by `depthShade`. `material0..2` colour hits with matId < 1, 1..2 and > 2
 * (torus/boxFrame 0.5, sphere/octahedron 1.5, plane 2.5 by default). A cosine palette over
 * `dist * acidFreq` is added at `paletteGain` (0 = off). The camera sits at the origin looking down +z.
 */
const SPHERE_MARCH_PARAMS = [
  { name: 'maxSteps', type: 'f32' as const, default: 96.0, structural: true },
  { name: 'maxDist', type: 'f32' as const, default: 80.0 },
  { name: 'eps', type: 'f32' as const, default: 0.002 },
  { name: 'fog', type: 'f32' as const, default: 0.0001 },
  { name: 'acidFreq', type: 'f32' as const, default: 100.0 },
  { name: 'skyColor', type: 'vec4' as const, default: [0.0, 0.0, 0.0, 1.0] },
  // < 1 for SDFs that are no longer Lipschitz-1 (after .displace() / .warp() / .twist()), so the march does not overstep.
  { name: 'stepScale', type: 'f32' as const, default: 1.0 },
  { name: 'paletteA', type: 'vec4' as const, default: PALETTE_DEFAULTS.a },
  { name: 'paletteB', type: 'vec4' as const, default: PALETTE_DEFAULTS.b },
  { name: 'paletteC', type: 'vec4' as const, default: PALETTE_DEFAULTS.c },
  { name: 'paletteD', type: 'vec4' as const, default: PALETTE_DEFAULTS.d },
  { name: 'paletteGain', type: 'f32' as const, default: 0.0 },
  { name: 'lightPos', type: 'vec4' as const, default: [2.0, 3.0, -1.0, 0.0] },
  { name: 'lightColor', type: 'vec4' as const, default: [1.0, 1.0, 1.0, 1.0] },
  { name: 'material0', type: 'vec4' as const, default: [0.8, 0.8, 0.8, 1.0] },
  { name: 'material1', type: 'vec4' as const, default: [0.8, 0.8, 0.8, 1.0] },
  { name: 'material2', type: 'vec4' as const, default: [0.8, 0.8, 0.8, 1.0] },
  { name: 'ambient', type: 'f32' as const, default: 0.1 },
  { name: 'depthShade', type: 'f32' as const, default: 0.0 },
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

/**
 * Heightfield terrain over an SField2D (height = 0.2 + field(xz * 0.08) * heightScale). The camera flies
 * along +z at `speed` (world units per second of `fx_time`) at `altitude`, bobbing by `bobAmp` at
 * `bobRate` rad/s. No other motion: everything that moves is one of those params (0 = still).
 * Terrain: `(lambert * groundColor + spec) * lightColor + rim * fresnel`, plus a cosine palette over the
 * field at `paletteGain`. The sky is that palette over the field, scrolled by `skySpeed`.
 */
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
    { name: 'bobAmp', type: 'f32', default: 0.0 },
    { name: 'bobRate', type: 'f32', default: 0.2 },
    { name: 'skySpeed', type: 'f32', default: 0.0 },
    { name: 'paletteA', type: 'vec4', default: PALETTE_DEFAULTS.a },
    { name: 'paletteB', type: 'vec4', default: PALETTE_DEFAULTS.b },
    { name: 'paletteC', type: 'vec4', default: PALETTE_DEFAULTS.c },
    { name: 'paletteD', type: 'vec4', default: PALETTE_DEFAULTS.d },
    { name: 'paletteGain', type: 'f32', default: 0.5 },
    { name: 'groundColor', type: 'vec4', default: [0.5, 0.5, 0.5, 1.0] },
    { name: 'lightColor', type: 'vec4', default: [1.0, 1.0, 1.0, 1.0] },
    { name: 'rim', type: 'f32', default: 0.2 },
  ],
  emitBridge({ id, upstreamFn, uvGlsl, uvWgsl, glslParams, wgslParams }) {
    const normFn = `fx_height_normal_${id}`;
    const marchFn = `fx_height_march_${id}`;
    const args = (uv: string, ps: readonly string[]) => `${marchFn}(${[uv, ...ps].join(', ')})`;

    return {
      glslHelper: `
vec3 ${normFn}(vec3 p, float heightScale) {
  float e = 0.025;
  float hx = (${upstreamFn}((p.xz + vec2(e, 0.0)) * 0.08) - ${upstreamFn}((p.xz - vec2(e, 0.0)) * 0.08)) * heightScale;
  float hz = (${upstreamFn}((p.xz + vec2(0.0, e)) * 0.08) - ${upstreamFn}((p.xz - vec2(0.0, e)) * 0.08)) * heightScale;
  return normalize(vec3(-hx, 2.0 * e, -hz));
}

vec4 ${marchFn}(vec2 uv, float maxSteps, float maxDist, float stepScale, float speed, float altitude, float fog, float heightScale,
    float bobAmp, float bobRate, float skySpeed, vec4 palA, vec4 palB, vec4 palC, vec4 palD, float palGain,
    vec4 groundColor, vec4 lightColor, float rim) {
  vec2 res = max(fx_resolution, vec2(1.0));
  float aspect = res.x / res.y;
  vec2 pUv = vec2(uv.x - 0.5, 0.5 - uv.y) * vec2(aspect, 1.0);
  float zTravel = fx_time * speed;
  vec3 ro = vec3(0.0, altitude + sin(fx_time * bobRate) * bobAmp, zTravel);
  vec3 lookAt = vec3(0.0, 0.0, zTravel + 20.0);
  vec3 forward = normalize(lookAt - ro);
  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
  vec3 up = normalize(cross(right, forward));
  vec3 localRd = normalize(vec3(pUv, 1.5));
  vec3 rd = right * localRd.x + up * localRd.y + forward * localRd.z;
  vec3 lightPos = vec3(0.0, 10.0, zTravel + 10.5);
  float skyT = ${upstreamFn}(pUv * 0.5 + vec2(0.0, fx_time * skySpeed));
  vec3 skyColor = palA.rgb + palB.rgb * cos(6.2831853 * (palC.rgb * skyT + palD.rgb));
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
    col = (diff * groundColor.rgb + pow(spec, 10.0) * fresnel) * lightColor.rgb;
    col += vec3(fresnel * rim);
    float palT = ${upstreamFn}(pos.xz * 0.032) * dist * 0.25;
    col += (palA.rgb + palB.rgb * cos(6.2831853 * (palC.rgb * palT + palD.rgb))) * palGain;
  }
  col = mix(col, skyColor, 1.0 - exp(-max(fog, 0.0) * dist * dist * dist));
  return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
}
`,
      wgslHelper: `
fn ${normFn}(p: vec3<f32>, heightScale: f32) -> vec3<f32> {
  let e: f32 = 0.025;
  let hx = (${upstreamFn}((p.xz + vec2<f32>(e, 0.0)) * vec2<f32>(0.08)) - ${upstreamFn}((p.xz - vec2<f32>(e, 0.0)) * vec2<f32>(0.08))) * heightScale;
  let hz = (${upstreamFn}((p.xz + vec2<f32>(0.0, e)) * vec2<f32>(0.08)) - ${upstreamFn}((p.xz - vec2<f32>(0.0, e)) * vec2<f32>(0.08))) * heightScale;
  return normalize(vec3<f32>(-hx, 2.0 * e, -hz));
}

fn ${marchFn}(uv: vec2<f32>, maxSteps: f32, maxDist: f32, stepScale: f32, speed: f32, altitude: f32, fog: f32, heightScale: f32,
    bobAmp: f32, bobRate: f32, skySpeed: f32, palA: vec4<f32>, palB: vec4<f32>, palC: vec4<f32>, palD: vec4<f32>, palGain: f32,
    groundColor: vec4<f32>, lightColor: vec4<f32>, rim: f32) -> vec4<f32> {
  let res = max(fxUniforms.fx_resolution, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let pUv = vec2<f32>(uv.x - 0.5, 0.5 - uv.y) * vec2<f32>(aspect, 1.0);
  let zTravel = fxUniforms.fx_time * speed;
  let ro = vec3<f32>(0.0, altitude + sin(fxUniforms.fx_time * bobRate) * bobAmp, zTravel);
  let lookAt = vec3<f32>(0.0, 0.0, zTravel + 20.0);
  let forward = normalize(lookAt - ro);
  let right = normalize(cross(forward, vec3<f32>(0.0, 1.0, 0.0)));
  let up = normalize(cross(right, forward));
  let localRd = normalize(vec3<f32>(pUv, 1.5));
  let rd = right * vec3<f32>(localRd.x) + up * vec3<f32>(localRd.y) + forward * vec3<f32>(localRd.z);
  let lightPos = vec3<f32>(0.0, 10.0, zTravel + 10.5);
  let skyT = ${upstreamFn}(pUv * vec2<f32>(0.5) + vec2<f32>(0.0, fxUniforms.fx_time * skySpeed));
  let skyColor = palA.rgb + palB.rgb * cos(vec3<f32>(6.2831853) * (palC.rgb * vec3<f32>(skyT) + palD.rgb));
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
    col = (vec3<f32>(diff) * groundColor.rgb + vec3<f32>(pow(spec, 10.0) * fresnel)) * lightColor.rgb;
    col = col + vec3<f32>(fresnel * rim);
    let palT = ${upstreamFn}(pos.xz * vec2<f32>(0.032)) * dist * 0.25;
    col = col + (palA.rgb + palB.rgb * cos(vec3<f32>(6.2831853) * (palC.rgb * vec3<f32>(palT) + palD.rgb))) * vec3<f32>(palGain);
  }
  col = mix(col, skyColor, vec3<f32>(1.0 - exp(-max(fog, 0.0) * dist * dist * dist)));
  return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
`,
      glslExpr: args(uvGlsl, glslParams),
      wgslExpr: args(uvWgsl, wgslParams),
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
  swirlSdf3Primitive,
  waveYSdf3Primitive,
  unionSdf3Primitive,
  smoothUnionSdf3Primitive,
  subtractSdf3Primitive,
  intersectSdf3Primitive,
  sphereMarchPrimitive,
  marchPrimitive,
  heightMarchPrimitive,
];
