import { instantiateBridge } from './bridgeShaders';
import type { FxBridgeEmitContext, FxBridgeEmitResult, FxPrimitiveDef } from '../types';

/*
 * Phase 3 fields: 3D scalar / vector / color fields, 2D flow fields, and the
 * `.volumeMarch()` renderer bridge.
 *
 *   SField3D   vec3 -> float   vnoise3, fbm3 (+ translate / scroll / warp / mask / remap)
 *   V4Field3D  vec3 -> vec4    SField3D.colorize(lo, hi)   (rgb = colour, a = density)
 *   V3Field3D  vec3 -> vec3    curl3, flow3                 (consumed by .warp() on Sdf3D / SField3D)
 *   V2Field2D  vec2 -> vec2    curl2, flow2                 (consumed by .warp() on Color2D / SField2D)
 *
 * Every primitive embeds its own prefixed copy of the noise helpers: the compiler
 * deduplicates snippets per primitive, so shared helper names would be redefined
 * as soon as two of these primitives meet in one fused pass.
 */

// ---------------------------------------------------------------------------
// Shared noise helpers: a sine-free hash (so GLSL and WGSL agree as far as f32
// allows) and quintic-faded trilinear value noise in [0, 1].
// ---------------------------------------------------------------------------

function noise3Glsl(prefix: string): string {
  return `
float ${prefix}_hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float ${prefix}_noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  // Quintic fade: C2-continuous, so derivative-based fields (curl) have no lattice seams.
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(${prefix}_hash(i), ${prefix}_hash(i + vec3(1.0, 0.0, 0.0)), u.x),
        mix(${prefix}_hash(i + vec3(0.0, 1.0, 0.0)), ${prefix}_hash(i + vec3(1.0, 1.0, 0.0)), u.x), u.y),
    mix(mix(${prefix}_hash(i + vec3(0.0, 0.0, 1.0)), ${prefix}_hash(i + vec3(1.0, 0.0, 1.0)), u.x),
        mix(${prefix}_hash(i + vec3(0.0, 1.0, 1.0)), ${prefix}_hash(i + vec3(1.0, 1.0, 1.0)), u.x), u.y),
    u.z
  );
}
`;
}

function noise3Wgsl(prefix: string): string {
  return `
fn ${prefix}_hash(q: vec3<f32>) -> f32 {
  var p = fract(q * 0.1031);
  p = p + vec3<f32>(dot(p, p.zyx + vec3<f32>(31.32)));
  return fract((p.x + p.y) * p.z);
}

fn ${prefix}_noise(p: vec3<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(${prefix}_hash(i), ${prefix}_hash(i + vec3<f32>(1.0, 0.0, 0.0)), u.x),
        mix(${prefix}_hash(i + vec3<f32>(0.0, 1.0, 0.0)), ${prefix}_hash(i + vec3<f32>(1.0, 1.0, 0.0)), u.x), u.y),
    mix(mix(${prefix}_hash(i + vec3<f32>(0.0, 0.0, 1.0)), ${prefix}_hash(i + vec3<f32>(1.0, 0.0, 1.0)), u.x),
        mix(${prefix}_hash(i + vec3<f32>(0.0, 1.0, 1.0)), ${prefix}_hash(i + vec3<f32>(1.0, 1.0, 1.0)), u.x), u.y),
    u.z
  );
}
`;
}

// Gradient noise in roughly [-1, 1] for the vector fields. Value noise is unusable there:
// its derivative vanishes on every lattice plane, so a curl built from it collapses to
// zero along straight grid lines and warps show axis-aligned seams.
function gnoise3Glsl(prefix: string): string {
  return `
vec3 ${prefix}_grad(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return normalize(fract((p.xxy + p.yxx) * p.zyx) * 2.0 - 1.0 + vec3(0.0001));
}

float ${prefix}_gnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return 1.15 * mix(
    mix(mix(dot(${prefix}_grad(i), f),
            dot(${prefix}_grad(i + vec3(1.0, 0.0, 0.0)), f - vec3(1.0, 0.0, 0.0)), u.x),
        mix(dot(${prefix}_grad(i + vec3(0.0, 1.0, 0.0)), f - vec3(0.0, 1.0, 0.0)),
            dot(${prefix}_grad(i + vec3(1.0, 1.0, 0.0)), f - vec3(1.0, 1.0, 0.0)), u.x), u.y),
    mix(mix(dot(${prefix}_grad(i + vec3(0.0, 0.0, 1.0)), f - vec3(0.0, 0.0, 1.0)),
            dot(${prefix}_grad(i + vec3(1.0, 0.0, 1.0)), f - vec3(1.0, 0.0, 1.0)), u.x),
        mix(dot(${prefix}_grad(i + vec3(0.0, 1.0, 1.0)), f - vec3(0.0, 1.0, 1.0)),
            dot(${prefix}_grad(i + vec3(1.0, 1.0, 1.0)), f - vec3(1.0, 1.0, 1.0)), u.x), u.y),
    u.z
  );
}
`;
}

function gnoise3Wgsl(prefix: string): string {
  return `
fn ${prefix}_grad(q: vec3<f32>) -> vec3<f32> {
  var p = fract(q * vec3<f32>(0.1031, 0.1030, 0.0973));
  p = p + vec3<f32>(dot(p, p.yxz + vec3<f32>(33.33)));
  return normalize(fract((p.xxy + p.yxx) * p.zyx) * 2.0 - vec3<f32>(1.0) + vec3<f32>(0.0001));
}

fn ${prefix}_gnoise(p: vec3<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return 1.15 * mix(
    mix(mix(dot(${prefix}_grad(i), f),
            dot(${prefix}_grad(i + vec3<f32>(1.0, 0.0, 0.0)), f - vec3<f32>(1.0, 0.0, 0.0)), u.x),
        mix(dot(${prefix}_grad(i + vec3<f32>(0.0, 1.0, 0.0)), f - vec3<f32>(0.0, 1.0, 0.0)),
            dot(${prefix}_grad(i + vec3<f32>(1.0, 1.0, 0.0)), f - vec3<f32>(1.0, 1.0, 0.0)), u.x), u.y),
    mix(mix(dot(${prefix}_grad(i + vec3<f32>(0.0, 0.0, 1.0)), f - vec3<f32>(0.0, 0.0, 1.0)),
            dot(${prefix}_grad(i + vec3<f32>(1.0, 0.0, 1.0)), f - vec3<f32>(1.0, 0.0, 1.0)), u.x),
        mix(dot(${prefix}_grad(i + vec3<f32>(0.0, 1.0, 1.0)), f - vec3<f32>(0.0, 1.0, 1.0)),
            dot(${prefix}_grad(i + vec3<f32>(1.0, 1.0, 1.0)), f - vec3<f32>(1.0, 1.0, 1.0)), u.x), u.y),
    u.z
  );
}
`;
}

// ---------------------------------------------------------------------------
// SField3D sources
// ---------------------------------------------------------------------------

export const vnoise3Primitive: FxPrimitiveDef = {
  name: 'vnoise3',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'SField3D',
  params: [
    { name: 'scale', type: 'f32', default: 3.0 },
    { name: 'speed', type: 'f32', default: 0.2 },
  ],
  glsl: `${noise3Glsl('fx_sc_vn3')}
float fx_prim_vnoise3(vec3 p, float scale, float speed) {
  return fx_sc_vn3_noise(p * max(scale, 0.001) - vec3(0.0, fx_time * speed, 0.0));
}
`,
  wgsl: `${noise3Wgsl('fx_sc_vn3')}
fn fx_prim_vnoise3(p: vec3<f32>, scale: f32, speed: f32) -> f32 {
  return fx_sc_vn3_noise(p * max(scale, 0.001) - vec3<f32>(0.0, fxUniforms.fx_time * speed, 0.0));
}
`,
  provenance: 'original',
};

/** Cellular (Worley F1) noise as a 3D scalar field. Shader body lives in `slang/worley3.slang`. */
export const worley3Primitive: FxPrimitiveDef = {
  name: 'worley3',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'SField3D',
  params: [
    { name: 'scale', type: 'f32', default: 3.0 },
    { name: 'speed', type: 'f32', default: 0.2 },
    { name: 'jitter', type: 'f32', default: 1.0 },
  ],
  glsl: '', // filled from the compiled Slang source
  provenance: 'original',
};

export const fbm3Primitive: FxPrimitiveDef = {
  name: 'fbm3',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'SField3D',
  params: [
    { name: 'octaves', type: 'f32', default: 4.0, structural: true },
    { name: 'gain', type: 'f32', default: 0.5 },
    { name: 'lacunarity', type: 'f32', default: 2.0 },
    { name: 'scale', type: 'f32', default: 2.0 },
    { name: 'speed', type: 'f32', default: 0.15 },
    { name: 'seed', type: 'f32', default: 0.0 },
  ],
  glsl: `${noise3Glsl('fx_sc_fbm3')}
float fx_prim_fbm3(vec3 p, float octaves, float gain, float lacunarity, float scale, float speed, float seed) {
  // Rotate between octaves so the lattice axes do not line up.
  mat3 m = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
  vec3 q = p * max(scale, 0.001) - vec3(0.0, fx_time * speed, 0.0) + vec3(seed * 37.17, seed * -19.83, seed * 11.41);
  float amp = 0.5;
  float total = 0.0;
  float norm = 0.0;
  float lac = max(1.0, lacunarity);
  float g = clamp(gain, 0.05, 0.95);
  int count = clamp(int(floor(octaves + 0.5)), 1, 8);
  for (int i = 0; i < 8; i++) {
    if (i >= count) break;
    total += amp * fx_sc_fbm3_noise(q);
    norm += amp;
    q = m * q * lac;
    amp *= g;
  }
  return total / max(norm, 0.0001);
}
`,
  wgsl: `${noise3Wgsl('fx_sc_fbm3')}
fn fx_prim_fbm3(p: vec3<f32>, octaves: f32, gain: f32, lacunarity: f32, scale: f32, speed: f32, seed: f32) -> f32 {
  let m = mat3x3<f32>(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
  var q = p * max(scale, 0.001) - vec3<f32>(0.0, fxUniforms.fx_time * speed, 0.0) + vec3<f32>(seed * 37.17, seed * -19.83, seed * 11.41);
  var amp: f32 = 0.5;
  var total: f32 = 0.0;
  var norm: f32 = 0.0;
  let lac = max(1.0, lacunarity);
  let g = clamp(gain, 0.05, 0.95);
  let count: i32 = clamp(i32(floor(octaves + 0.5)), 1, 8);
  for (var i: i32 = 0; i < 8; i = i + 1) {
    if (i >= count) { break; }
    total = total + amp * fx_sc_fbm3_noise(q);
    norm = norm + amp;
    q = m * q * lac;
    amp = amp * g;
  }
  return total / max(norm, 0.0001);
}
`,
  provenance: 'original',
};

// ---------------------------------------------------------------------------
// SField3D domain ops (coord), combiners, and colour mapping
// ---------------------------------------------------------------------------

export const translateSField3Primitive: FxPrimitiveDef = {
  name: 'translate',
  fnName: 'fx_prim_sf3_translate',
  tier: 'pixel',
  category: 'coord',
  inputDomain: 'SField3D',
  outputDomain: 'SField3D',
  params: [
    { name: 'x', type: 'f32', default: 0.0 },
    { name: 'y', type: 'f32', default: 0.0 },
    { name: 'z', type: 'f32', default: 0.0 },
  ],
  glsl: `
vec3 fx_prim_sf3_translate(vec3 p, float x, float y, float z) {
  return p - vec3(x, y, z);
}
`,
  wgsl: `
fn fx_prim_sf3_translate(p: vec3<f32>, x: f32, y: f32, z: f32) -> vec3<f32> {
  return p - vec3<f32>(x, y, z);
}
`,
  provenance: 'original',
};

/** Moves the field with a constant velocity (units per second), e.g. drifting fog. */
export const scrollSField3Primitive: FxPrimitiveDef = {
  name: 'scroll',
  fnName: 'fx_prim_sf3_scroll',
  tier: 'pixel',
  category: 'coord',
  inputDomain: 'SField3D',
  outputDomain: 'SField3D',
  params: [
    { name: 'x', type: 'f32', default: 0.0 },
    { name: 'y', type: 'f32', default: 0.2 },
    { name: 'z', type: 'f32', default: 0.0 },
  ],
  glsl: `
vec3 fx_prim_sf3_scroll(vec3 p, float x, float y, float z) {
  return p - vec3(x, y, z) * fx_time;
}
`,
  wgsl: `
fn fx_prim_sf3_scroll(p: vec3<f32>, x: f32, y: f32, z: f32) -> vec3<f32> {
  return p - vec3<f32>(x, y, z) * fxUniforms.fx_time;
}
`,
  provenance: 'original',
};

/** Fades density to zero outside a 3D SDF: `field * (1 - smoothstep(-softness, softness, sdf))`. */
export const maskSField3Primitive: FxPrimitiveDef = {
  name: 'mask',
  fnName: 'fx_prim_sf3_mask',
  tier: 'pixel',
  category: 'combine',
  inputDomain: 'SField3D',
  outputDomain: 'SField3D',
  chainArgs: ['shape'],
  chainArgDomains: ['Sdf3D'],
  params: [{ name: 'softness', type: 'f32', default: 0.25 }],
  glsl: `
float fx_prim_sf3_mask(float v, vec2 shape, float softness) {
  float s = max(softness, 0.0001);
  return v * (1.0 - smoothstep(-s, s, shape.x));
}
`,
  wgsl: `
fn fx_prim_sf3_mask(v: f32, shape: vec2<f32>, softness: f32) -> f32 {
  let s = max(softness, 0.0001);
  return v * (1.0 - smoothstep(-s, s, shape.x));
}
`,
  provenance: 'original',
};

/**
 * Contrast curve for densities: a smoothstep from `lo` to `hi` (cloud coverage / thresholding).
 * `lo > hi` inverts it (e.g. `worley3().remap(0.15, 0.0)` is dense at the feature points); written out
 * because GLSL/WGSL `smoothstep` is undefined when the edges are reversed.
 */
export const remapSField3Primitive: FxPrimitiveDef = {
  name: 'remap',
  fnName: 'fx_prim_sf3_remap',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'SField3D',
  outputDomain: 'SField3D',
  params: [
    { name: 'lo', type: 'f32', default: 0.4 },
    { name: 'hi', type: 'f32', default: 0.7 },
  ],
  glsl: `
float fx_prim_sf3_remap(float v, vec3 p, float lo, float hi) {
  float span = hi - lo;
  span = abs(span) < 0.0001 ? 0.0001 : span;
  float t = clamp((v - lo) / span, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}
`,
  wgsl: `
fn fx_prim_sf3_remap(v: f32, p: vec3<f32>, lo: f32, hi: f32) -> f32 {
  let span = select(hi - lo, 0.0001, abs(hi - lo) < 0.0001);
  let t = clamp((v - lo) / span, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}
`,
  provenance: 'original',
};

/** SField3D -> V4Field3D (`Color3D`): colour ramp from `lo` to `hi`, density passed through as alpha. */
export const colorizeSField3Primitive: FxPrimitiveDef = {
  name: 'colorize',
  fnName: 'fx_prim_sf3_colorize',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'SField3D',
  outputDomain: 'V4Field3D',
  params: [
    { name: 'lo', type: 'vec4', default: [0.2, 0.25, 0.45, 1.0] },
    { name: 'hi', type: 'vec4', default: [1.0, 0.85, 0.7, 1.0] },
  ],
  glsl: `
vec4 fx_prim_sf3_colorize(float v, vec3 p, vec4 lo, vec4 hi) {
  return vec4(mix(lo.rgb, hi.rgb, clamp(v, 0.0, 1.0)), v);
}
`,
  wgsl: `
fn fx_prim_sf3_colorize(v: f32, p: vec3<f32>, lo: vec4<f32>, hi: vec4<f32>) -> vec4<f32> {
  return vec4<f32>(mix(lo.rgb, hi.rgb, vec3<f32>(clamp(v, 0.0, 1.0))), v);
}
`,
  provenance: 'original',
};

// ---------------------------------------------------------------------------
// Sdf3D <- SField3D displacement
// ---------------------------------------------------------------------------

/**
 * Adds `(field - 0.5) * amount` to the distance. Displacement breaks the Lipschitz-1
 * bound, so keep `amount` small (or the march will overstep thin features).
 */
export const displaceSdf3Primitive: FxPrimitiveDef = {
  name: 'displace',
  fnName: 'fx_prim_sdf3_displace',
  tier: 'pixel',
  category: 'combine',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  chainArgs: ['field'],
  chainArgDomains: ['SField3D'],
  params: [{ name: 'amount', type: 'f32', default: 0.1 }],
  glsl: `
vec2 fx_prim_sdf3_displace(vec2 d, float field, float amount) {
  return vec2(d.x + (field - 0.5) * amount, d.y);
}
`,
  wgsl: `
fn fx_prim_sdf3_displace(d: vec2<f32>, field: f32, amount: f32) -> vec2<f32> {
  return vec2<f32>(d.x + (field - 0.5) * amount, d.y);
}
`,
  provenance: 'original',
};

/**
 * Writes a field into the shape's material, in the shape's own space, so the texture stays on the
 * shape as it turns and moves (put `.texture()` before `.rotate()` / `.translate()`). The field goes
 * into the fraction of matId, around the material's centre (0.5, 1.5, 2.5): which material it is
 * does not change. The value written is `field * amount`: 0 leaves the surface as it is, positive
 * goes toward white (frost, cracks), negative darker and clearer. Fields like `worley3` run 0..1, so
 * shape them with `.remap()` first. `.march({ texture })` sets how strongly each material shows it.
 */
export const textureSdf3Primitive: FxPrimitiveDef = {
  name: 'texture',
  fnName: 'fx_prim_sdf3_texture',
  tier: 'pixel',
  category: 'combine',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  chainArgs: ['field'],
  chainArgDomains: ['SField3D'],
  params: [{ name: 'amount', type: 'f32', default: 1.0 }],
  glsl: `
vec2 fx_prim_sdf3_texture(vec2 d, float field, float amount) {
  float c = floor(d.y) + 0.5;
  return vec2(d.x, c + clamp(field * amount * 0.49, -0.49, 0.49));
}
`,
  wgsl: `
fn fx_prim_sdf3_texture(d: vec2<f32>, field: f32, amount: f32) -> vec2<f32> {
  let c = floor(d.y) + 0.5;
  return vec2<f32>(d.x, c + clamp(field * amount * 0.49, -0.49, 0.49));
}
`,
  provenance: 'original',
};

// ---------------------------------------------------------------------------
// Vector / flow fields
// ---------------------------------------------------------------------------

export const curl2Primitive: FxPrimitiveDef = {
  name: 'curl2',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'V2Field2D',
  params: [
    { name: 'scale', type: 'f32', default: 3.0 },
    { name: 'speed', type: 'f32', default: 0.2 },
  ],
  glsl: `${gnoise3Glsl('fx_sc_curl2')}
vec2 fx_prim_curl2(vec2 uv, float scale, float speed) {
  // Divergence-free: rotate the gradient of a scalar potential by 90 degrees.
  // Derivatives are taken in noise space, so the magnitude is ~1 regardless of scale.
  vec3 q = vec3(uv * max(scale, 0.001), fx_time * speed);
  float e = 0.05;
  float dx = fx_sc_curl2_gnoise(q + vec3(e, 0.0, 0.0)) - fx_sc_curl2_gnoise(q - vec3(e, 0.0, 0.0));
  float dy = fx_sc_curl2_gnoise(q + vec3(0.0, e, 0.0)) - fx_sc_curl2_gnoise(q - vec3(0.0, e, 0.0));
  return vec2(dy, -dx) / (2.0 * e);
}
`,
  wgsl: `${gnoise3Wgsl('fx_sc_curl2')}
fn fx_prim_curl2(uv: vec2<f32>, scale: f32, speed: f32) -> vec2<f32> {
  let q = vec3<f32>(uv * max(scale, 0.001), fxUniforms.fx_time * speed);
  let e: f32 = 0.05;
  let dx = fx_sc_curl2_gnoise(q + vec3<f32>(e, 0.0, 0.0)) - fx_sc_curl2_gnoise(q - vec3<f32>(e, 0.0, 0.0));
  let dy = fx_sc_curl2_gnoise(q + vec3<f32>(0.0, e, 0.0)) - fx_sc_curl2_gnoise(q - vec3<f32>(0.0, e, 0.0));
  return vec2<f32>(dy, -dx) / (2.0 * e);
}
`,
  provenance: 'original',
};

export const flow2Primitive: FxPrimitiveDef = {
  name: 'flow2',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'V2Field2D',
  params: [
    { name: 'scale', type: 'f32', default: 3.0 },
    { name: 'speed', type: 'f32', default: 0.2 },
  ],
  glsl: `${gnoise3Glsl('fx_sc_flow2')}
vec2 fx_prim_flow2(vec2 uv, float scale, float speed) {
  // Unit-length direction whose angle follows the noise (one full turn per unit of noise).
  float a = fx_sc_flow2_gnoise(vec3(uv * max(scale, 0.001), fx_time * speed)) * 6.2831853;
  return vec2(cos(a), sin(a));
}
`,
  wgsl: `${gnoise3Wgsl('fx_sc_flow2')}
fn fx_prim_flow2(uv: vec2<f32>, scale: f32, speed: f32) -> vec2<f32> {
  let a = fx_sc_flow2_gnoise(vec3<f32>(uv * max(scale, 0.001), fxUniforms.fx_time * speed)) * 6.2831853;
  return vec2<f32>(cos(a), sin(a));
}
`,
  provenance: 'original',
};

export const curl3Primitive: FxPrimitiveDef = {
  name: 'curl3',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'V3Field3D',
  params: [
    { name: 'scale', type: 'f32', default: 2.0 },
    { name: 'speed', type: 'f32', default: 0.2 },
  ],
  glsl: `${gnoise3Glsl('fx_sc_curl3')}
vec3 fx_sc_curl3_pot(vec3 q) {
  return vec3(
    fx_sc_curl3_gnoise(q),
    fx_sc_curl3_gnoise(q + vec3(31.4, 47.2, 12.9)),
    fx_sc_curl3_gnoise(q + vec3(-19.1, 33.7, 71.3))
  );
}

vec3 fx_prim_curl3(vec3 p, float scale, float speed) {
  // curl of a noise vector potential: divergence-free 3D flow.
  vec3 q = p * max(scale, 0.001) - vec3(0.0, fx_time * speed, 0.0);
  float e = 0.05;
  vec3 dx = fx_sc_curl3_pot(q + vec3(e, 0.0, 0.0)) - fx_sc_curl3_pot(q - vec3(e, 0.0, 0.0));
  vec3 dy = fx_sc_curl3_pot(q + vec3(0.0, e, 0.0)) - fx_sc_curl3_pot(q - vec3(0.0, e, 0.0));
  vec3 dz = fx_sc_curl3_pot(q + vec3(0.0, 0.0, e)) - fx_sc_curl3_pot(q - vec3(0.0, 0.0, e));
  return vec3(dy.z - dz.y, dz.x - dx.z, dx.y - dy.x) / (2.0 * e);
}
`,
  wgsl: `${gnoise3Wgsl('fx_sc_curl3')}
fn fx_sc_curl3_pot(q: vec3<f32>) -> vec3<f32> {
  return vec3<f32>(
    fx_sc_curl3_gnoise(q),
    fx_sc_curl3_gnoise(q + vec3<f32>(31.4, 47.2, 12.9)),
    fx_sc_curl3_gnoise(q + vec3<f32>(-19.1, 33.7, 71.3))
  );
}

fn fx_prim_curl3(p: vec3<f32>, scale: f32, speed: f32) -> vec3<f32> {
  let q = p * max(scale, 0.001) - vec3<f32>(0.0, fxUniforms.fx_time * speed, 0.0);
  let e: f32 = 0.05;
  let dx = fx_sc_curl3_pot(q + vec3<f32>(e, 0.0, 0.0)) - fx_sc_curl3_pot(q - vec3<f32>(e, 0.0, 0.0));
  let dy = fx_sc_curl3_pot(q + vec3<f32>(0.0, e, 0.0)) - fx_sc_curl3_pot(q - vec3<f32>(0.0, e, 0.0));
  let dz = fx_sc_curl3_pot(q + vec3<f32>(0.0, 0.0, e)) - fx_sc_curl3_pot(q - vec3<f32>(0.0, 0.0, e));
  return vec3<f32>(dy.z - dz.y, dz.x - dx.z, dx.y - dy.x) / (2.0 * e);
}
`,
  provenance: 'original',
};

export const flow3Primitive: FxPrimitiveDef = {
  name: 'flow3',
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'V3Field3D',
  params: [
    { name: 'scale', type: 'f32', default: 2.0 },
    { name: 'speed', type: 'f32', default: 0.2 },
  ],
  glsl: `${gnoise3Glsl('fx_sc_flow3')}
vec3 fx_prim_flow3(vec3 p, float scale, float speed) {
  // Unit direction on the sphere from two noise channels (azimuth + height).
  vec3 q = p * max(scale, 0.001) - vec3(0.0, fx_time * speed, 0.0);
  float a = fx_sc_flow3_gnoise(q) * 6.2831853;
  float z = clamp(fx_sc_flow3_gnoise(q + vec3(17.3, -8.1, 29.6)) * 1.4, -1.0, 1.0);
  float r = sqrt(max(1.0 - z * z, 0.0));
  return vec3(r * cos(a), r * sin(a), z);
}
`,
  wgsl: `${gnoise3Wgsl('fx_sc_flow3')}
fn fx_prim_flow3(p: vec3<f32>, scale: f32, speed: f32) -> vec3<f32> {
  let q = p * max(scale, 0.001) - vec3<f32>(0.0, fxUniforms.fx_time * speed, 0.0);
  let a = fx_sc_flow3_gnoise(q) * 6.2831853;
  let z = clamp(fx_sc_flow3_gnoise(q + vec3<f32>(17.3, -8.1, 29.6)) * 1.4, -1.0, 1.0);
  let r = sqrt(max(1.0 - z * z, 0.0));
  return vec3<f32>(r * cos(a), r * sin(a), z);
}
`,
  provenance: 'original',
};

// ---------------------------------------------------------------------------
// .warp(field, amount): offset the lookup coordinate by a vector field
// (combineCoord: X.warp(V)(p) = X(p + V(p) * amount)). One registration per host
// domain, each with its own function name so they can share a fused pass.
// ---------------------------------------------------------------------------

function warpPrimitive(
  host: 'V4Field2D' | 'SField2D' | 'Sdf3D' | 'SField3D',
  fnName: string,
  defaultAmount: number,
): FxPrimitiveDef {
  const is3d = host === 'Sdf3D' || host === 'SField3D';
  const gT = is3d ? 'vec3' : 'vec2';
  const wT = is3d ? 'vec3<f32>' : 'vec2<f32>';
  return {
    name: 'warp',
    fnName,
    tier: 'pixel',
    category: 'combineCoord',
    inputDomain: host,
    outputDomain: host,
    chainArgs: ['field'],
    chainArgDomains: [is3d ? 'V3Field3D' : 'V2Field2D'],
    params: [{ name: 'amount', type: 'f32', default: defaultAmount }],
    glsl: `
${gT} ${fnName}(${gT} p, ${gT} v, float amount) {
  return p + v * amount;
}
`,
    wgsl: `
fn ${fnName}(p: ${wT}, v: ${wT}, amount: f32) -> ${wT} {
  return p + v * amount;
}
`,
    provenance: 'original',
  };
}

export const warpColor2Primitive = warpPrimitive('V4Field2D', 'fx_prim_c2_warp', 0.03);
export const warpSField2Primitive = warpPrimitive('SField2D', 'fx_prim_sf2_warp', 0.03);
export const warpSdf3Primitive = warpPrimitive('Sdf3D', 'fx_prim_sdf3_warp', 0.1);
export const warpSField3Primitive = warpPrimitive('SField3D', 'fx_prim_sf3_warp', 0.2);

// ---------------------------------------------------------------------------
// SField3D | V4Field3D -> Color2D: .volumeMarch()
// ---------------------------------------------------------------------------

/**
 * Fixed-step emission/absorption integration through a bounding sphere at the origin,
 * front to back, with optional self-shadowing (a short march towards the light per sample).
 * The camera orbits the origin at `cameraDist`; scalar fields are lit white, colour fields
 * use their own rgb. Both are multiplied by `albedo`.
 */
function makeVolumeMarchBridge(kind: 'scalar' | 'color') {
  return ({ id, upstreamFn, uvGlsl, uvWgsl, glslParams, wgslParams }: FxBridgeEmitContext): FxBridgeEmitResult => {
    // Shader bodies: slang/bridgeVolumeSample{Scalar,Color}.slang and slang/bridgeVolumeMarch.slang.
    const sampleFn = `fx_volume_sample_${id}`;
    const marchFn = `fx_volume_march_${id}`;
    const sample =
      kind === 'scalar'
        ? instantiateBridge('bridgeVolumeSampleScalar', id, sampleFn, { fx_scene_field: upstreamFn })
        : instantiateBridge('bridgeVolumeSampleColor', id, sampleFn, { fx_scene_color: upstreamFn });
    const march = instantiateBridge('bridgeVolumeMarch', id, marchFn, { fx_volume_sample: sampleFn });
    return {
      glslHelper: `${sample.glsl}\n\n${march.glsl}`,
      wgslHelper: `${sample.wgsl}\n\n${march.wgsl}`,
      glslExpr: `${marchFn}(${uvGlsl}, ${glslParams.join(', ')})`,
      wgslExpr: `${marchFn}(${uvWgsl}, ${wgslParams.join(', ')})`,
    };
  };
}

// Order must match the bridge signature in slang/bridgeVolumeMarch.slang (glslParams / wgslParams are passed positionally).
const VOLUME_MARCH_PARAMS = [
  { name: 'steps', type: 'f32' as const, default: 64.0, structural: true },
  { name: 'lightSteps', type: 'f32' as const, default: 6.0, structural: true },
  { name: 'density', type: 'f32' as const, default: 4.0 },
  { name: 'bounds', type: 'f32' as const, default: 1.5 },
  { name: 'cameraDist', type: 'f32' as const, default: 3.5 },
  { name: 'orbit', type: 'f32' as const, default: 0.1 },
  { name: 'ambient', type: 'f32' as const, default: 0.35 },
  { name: 'lightDir', type: 'vec4' as const, default: [0.6, 0.8, -0.4, 0.0] },
  { name: 'albedo', type: 'vec4' as const, default: [1.0, 1.0, 1.0, 1.0] },
  { name: 'skyColor', type: 'vec4' as const, default: [0.04, 0.05, 0.09, 1.0] },
];

export const volumeMarchSField3Primitive: FxPrimitiveDef = {
  name: 'volumeMarch',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'SField3D',
  outputDomain: 'V4Field2D',
  hoistUpstream: true,
  params: VOLUME_MARCH_PARAMS,
  emitBridge: makeVolumeMarchBridge('scalar'),
  provenance: 'original',
};

export const volumeMarchColor3Primitive: FxPrimitiveDef = {
  name: 'volumeMarch',
  tier: 'pixel',
  category: 'color',
  inputDomain: 'V4Field3D',
  outputDomain: 'V4Field2D',
  hoistUpstream: true,
  params: VOLUME_MARCH_PARAMS,
  emitBridge: makeVolumeMarchBridge('color'),
  provenance: 'original',
};

export const SCENE3D_FIELD_PRIMITIVES: readonly FxPrimitiveDef[] = [
  vnoise3Primitive,
  worley3Primitive,
  fbm3Primitive,
  translateSField3Primitive,
  scrollSField3Primitive,
  maskSField3Primitive,
  remapSField3Primitive,
  colorizeSField3Primitive,
  displaceSdf3Primitive,
  textureSdf3Primitive,
  curl2Primitive,
  flow2Primitive,
  curl3Primitive,
  flow3Primitive,
  warpColor2Primitive,
  warpSField2Primitive,
  warpSdf3Primitive,
  warpSField3Primitive,
  volumeMarchSField3Primitive,
  volumeMarchColor3Primitive,
];
