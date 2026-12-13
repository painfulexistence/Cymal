import { instantiateBridge } from './bridgeShaders';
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

/** A solid box with half-extents `w`, `h`, `d` (x, y, z): walls, stalls, slabs, cliffs. */
export const cuboidSdfPrimitive: FxPrimitiveDef = {
  name: 'cuboidSdf',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf3D',
  params: [
    { name: 'w', type: 'f32', default: 0.5 },
    { name: 'h', type: 'f32', default: 0.5 },
    { name: 'd', type: 'f32', default: 0.5 },
    { name: 'matId', type: 'f32', default: 0.5 },
  ],
  glsl: `
vec2 fx_prim_cuboidSdf(vec3 p, float w, float h, float d, float matId) {
  vec3 q = abs(p) - max(vec3(w, h, d), vec3(0.001));
  return vec2(length(max(q, vec3(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0), matId);
}
`,
  wgsl: `
fn fx_prim_cuboidSdf(p: vec3<f32>, w: f32, h: f32, d: f32, matId: f32) -> vec2<f32> {
  let q = abs(p) - max(vec3<f32>(w, h, d), vec3<f32>(0.001));
  return vec2<f32>(length(max(q, vec3<f32>(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0), matId);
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

/** Capped cylinder along y (radius, halfHeight). Shader body lives in `slang/cylinderSdf.slang`. */
export const cylinderSdfPrimitive: FxPrimitiveDef = {
  name: 'cylinderSdf',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf3D',
  params: [
    { name: 'radius', type: 'f32', default: 0.3 },
    { name: 'halfHeight', type: 'f32', default: 0.5 },
    { name: 'matId', type: 'f32', default: 0.5 },
  ],
  glsl: '', // filled from the compiled Slang source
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

/** Repeats the scene along z only, every `cellSize` units: a street, a corridor, a row of posts. */
export const repeatZSdf3Primitive: FxPrimitiveDef = {
  name: 'repeatZ',
  tier: 'pixel',
  category: 'coord',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  params: [{ name: 'cellSize', type: 'f32', default: 2.0 }],
  glsl: `
vec3 fx_prim_repeatZ(vec3 p, float cellSize) {
  float c = max(cellSize, 0.001);
  return vec3(p.x, p.y, (fract(p.z / c) - 0.5) * c);
}
`,
  wgsl: `
fn fx_prim_repeatZ(p: vec3<f32>, cellSize: f32) -> vec3<f32> {
  let c = max(cellSize, 0.001);
  return vec3<f32>(p.x, p.y, (fract(p.z / c) - 0.5) * c);
}
`,
  provenance: 'original',
};

/** Mirrors the scene across x = 0, so whatever stands at +x stands at -x too: both sides of a street. */
export const mirrorXSdf3Primitive: FxPrimitiveDef = {
  name: 'mirrorX',
  tier: 'pixel',
  category: 'coord',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  params: [],
  glsl: `
vec3 fx_prim_mirrorX(vec3 p) {
  return vec3(abs(p.x), p.y, p.z);
}
`,
  wgsl: `
fn fx_prim_mirrorX(p: vec3<f32>) -> vec3<f32> {
  return vec3<f32>(abs(p.x), p.y, p.z);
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
  optionalChains,
}: FxBridgeEmitContext): FxBridgeEmitResult {
  // Shader body: slang/bridgeSphereMarch.slang. Its `sky` argument sits in skyColor's slot: the
  // `sky` chain evaluated at this pixel when one is given, otherwise the flat skyColor.
  const marchFn = `fx_sphere_march_${id}`;
  const shader = instantiateBridge('bridgeSphereMarch', id, marchFn, { fx_scene_sdf: upstreamFn });
  const skyIdx = SPHERE_MARCH_PARAMS.findIndex((p) => p.name === 'skyColor');
  const sky = optionalChains.sky;
  const withSky = (ps: readonly string[], expr: string | undefined) =>
    expr === undefined ? ps : ps.map((p, i) => (i === skyIdx ? expr : p));
  const args = (uv: string, ps: readonly string[]) => `${marchFn}(${[uv, ...ps].join(', ')})`;
  return {
    glslHelper: shader.glsl,
    wgslHelper: shader.wgsl,
    glslExpr: args(uvGlsl, withSky(glslParams, sky?.glsl)),
    wgslExpr: args(uvWgsl, withSky(wgslParams, sky?.wgsl)),
  };
}

/** Default cosine-palette coefficients (the textbook rainbow); `.a` is unused. */
const PALETTE_DEFAULTS = {
  a: [0.5, 0.5, 0.5, 1.0],
  b: [0.5, 0.5, 0.5, 1.0],
  c: [1.0, 1.0, 1.0, 1.0],
  d: [0.0, 0.33, 0.67, 1.0],
};

/** `.march({ sky: <Color2D chain> })`: the colour behind the scene, read at each pixel. */
const MARCH_CHAIN_OPTIONS = [{ name: 'sky', domain: 'V4Field2D' as const }];

/**
 * Lighting: `(diffuse * material + spec) * lightColor`, where `diffuse` blends Lambert (with `ambient`)
 * toward hit distance / maxDist by `depthShade`. `material0..2` colour hits with matId < 1, 1..2 and > 2
 * (torus/boxFrame 0.5, sphere/octahedron 1.5, plane 2.5 by default). A cosine palette over
 * `dist * acidFreq` is added at `paletteGain` (0 = off). The camera sits at the origin looking down +z.
 * `translucency` and `emissive` are per material (x / y / z for material0 / 1 / 2): light through thin
 * parts, strongest when the light is behind (ice, wax, paper), and the material's colour added unlit
 * (lanterns, lamps). `shininess` is the specular exponent. `texture` (per material) shows the
 * field a shape's `.texture()` wrote: above the middle toward white (frost, cracks), below darker
 * and, for translucent materials, clearer.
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
  // Per material, x / y / z = material0 / 1 / 2: light through thin parts (ice, wax, paper) and unlit glow.
  { name: 'translucency', type: 'vec4' as const, default: [0.0, 0.0, 0.0, 0.0] },
  { name: 'emissive', type: 'vec4' as const, default: [0.0, 0.0, 0.0, 0.0] },
  { name: 'shininess', type: 'f32' as const, default: 10.0 },
  { name: 'texture', type: 'vec4' as const, default: [0.0, 0.0, 0.0, 0.0] },
];

export const sphereMarchPrimitive: FxPrimitiveDef = {
  name: 'sphereMarch',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'Sdf3D',
  outputDomain: 'V4Field2D',
  hoistUpstream: true,
  params: SPHERE_MARCH_PARAMS,
  optionalChainArgs: MARCH_CHAIN_OPTIONS,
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
  optionalChainArgs: MARCH_CHAIN_OPTIONS,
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
 * The camera's position is `fx_time * speed`, so keep `speed` constant (a speed that follows the music
 * jumps the camera). `yaw` turns the view left or right while flying straight, and `pitch` tilts it up
 * or down (radians); both are safe to animate. Land colour by
 * height and slope: `rockColor` on slopes steeper than `rockSlope` (1 - normal.y; 0 = off), `snowColor`
 * above `snowLine`, and a flat sea of `waterColor` at `waterLevel` that mirrors the sky. Heights run
 * 0.2 .. 0.2 + heightScale. `skyPalette` (0..1) mixes the palette sky toward a plain gradient from
 * `skyHorizon` to `skyTop`; `ambient` lifts the side away from the light. `detailAmount` adds finer noise
 * to the shading only (rock grain; 0 = off), `detailScale` features per world unit; it fades with distance.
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
    { name: 'yaw', type: 'f32', default: 0.0 },
    { name: 'pitch', type: 'f32', default: 0.0 },
    { name: 'waterLevel', type: 'f32', default: -1000.0 },
    { name: 'waterColor', type: 'vec4', default: [0.05, 0.2, 0.3, 1.0] },
    { name: 'snowLine', type: 'f32', default: 1000.0 },
    { name: 'snowColor', type: 'vec4', default: [0.95, 0.97, 1.0, 1.0] },
    { name: 'rockSlope', type: 'f32', default: 0.0 },
    { name: 'rockColor', type: 'vec4', default: [0.35, 0.32, 0.3, 1.0] },
    { name: 'skyPalette', type: 'f32', default: 1.0 },
    { name: 'skyTop', type: 'vec4', default: [0.25, 0.45, 0.8, 1.0] },
    { name: 'skyHorizon', type: 'vec4', default: [0.75, 0.82, 0.9, 1.0] },
    { name: 'ambient', type: 'f32', default: 0.0 },
    { name: 'detailAmount', type: 'f32', default: 0.0 },
    { name: 'detailScale', type: 'f32', default: 1.5 },
    { name: 'sunElevation', type: 'f32', default: 0.0 },
    { name: 'sunAzimuth', type: 'f32', default: 0.0 },
  ],
  emitBridge({ id, upstreamFn, uvGlsl, uvWgsl, glslParams, wgslParams }) {
    // Shader body: slang/bridgeHeightMarch.slang.
    const marchFn = `fx_height_march_${id}`;
    const shader = instantiateBridge('bridgeHeightMarch', id, marchFn, { fx_scene_height: upstreamFn });
    const args = (uv: string, ps: readonly string[]) => `${marchFn}(${[uv, ...ps].join(', ')})`;
    return {
      glslHelper: shader.glsl,
      wgslHelper: shader.wgsl,
      glslExpr: args(uvGlsl, glslParams),
      wgslExpr: args(uvWgsl, wgslParams),
    };
  },
  provenance: 'original',
};

export const SCENE3D_PRIMITIVES: readonly FxPrimitiveDef[] = [
  torusSdfPrimitive,
  boxFrameSdfPrimitive,
  cuboidSdfPrimitive,
  sphereSdfPrimitive,
  octahedronSdfPrimitive,
  cylinderSdfPrimitive,
  planeSdfPrimitive,
  translateSdf3Primitive,
  rotateSdf3Primitive,
  scrollZSdf3Primitive,
  repeatSdf3Primitive,
  repeatZSdf3Primitive,
  mirrorXSdf3Primitive,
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
