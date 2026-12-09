/**
 * Canonical manifest of all Slang-authored built-in primitives.
 * Shared by the CLI `build:slang` script and the Vite build/dev plugin.
 */
export const SLANG_PRIMITIVE_MANIFEST = [
  { name: 'src', tier: 'pixel', category: 'source', params: [] },
  {
    name: 'kaleid',
    tier: 'pixel',
    category: 'coord',
    params: [
      { name: 'sides', type: 'f32' },
      { name: 'strength', type: 'f32' },
      { name: 'center', type: 'vec2' },
    ],
  },
  {
    name: 'scale',
    tier: 'pixel',
    category: 'coord',
    params: [
      { name: 'amount', type: 'f32' },
      { name: 'center', type: 'vec2' },
    ],
  },
  {
    name: 'rotate',
    tier: 'pixel',
    category: 'coord',
    params: [
      { name: 'angle', type: 'f32' },
      { name: 'speed', type: 'f32' },
      { name: 'center', type: 'vec2' },
    ],
  },
  {
    name: 'waveWarp',
    tier: 'pixel',
    category: 'coord',
    params: [
      { name: 'amount', type: 'f32' },
      { name: 'freqX', type: 'f32' },
      { name: 'freqY', type: 'f32' },
      { name: 'speed', type: 'f32' },
    ],
  },
  {
    name: 'domainWarp',
    tier: 'pixel',
    category: 'coord',
    params: [
      { name: 'amount', type: 'f32' },
      { name: 'scale', type: 'f32' },
      { name: 'speed', type: 'f32' },
    ],
  },
  {
    name: 'hue',
    tier: 'pixel',
    category: 'color',
    params: [{ name: 'amount', type: 'f32' }],
  },
  {
    name: 'scanlines',
    tier: 'pixel',
    category: 'color',
    params: [
      { name: 'amount', type: 'f32' },
      { name: 'density', type: 'f32' },
      { name: 'speed', type: 'f32' },
    ],
  },
  {
    name: 'palette',
    tier: 'pixel',
    category: 'color',
    params: [
      { name: 'a', type: 'vec4' },
      { name: 'b', type: 'vec4' },
      { name: 'c', type: 'vec4' },
      { name: 'd', type: 'vec4' },
      { name: 'amount', type: 'f32' },
    ],
  },
  // `palette` on SField2D: `float4 fx_prim_<name>(float v, float2 uv, ...params)`.
  {
    name: 'paletteScalar',
    tier: 'pixel',
    category: 'scalarColor',
    params: [
      { name: 'a', type: 'vec4' },
      { name: 'b', type: 'vec4' },
      { name: 'c', type: 'vec4' },
      { name: 'd', type: 'vec4' },
    ],
  },
  {
    name: 'heartbeat',
    tier: 'pixel',
    category: 'color',
    params: [
      { name: 'pulseAmp', type: 'f32' },
      { name: 'rate', type: 'f32' },
      { name: 'gain', type: 'f32' },
      { name: 'lift', type: 'f32' },
    ],
  },
  // Sdf3D domain ops: `float3 fx_prim_<name>(float3 p, ...params)`.
  {
    name: 'twist',
    tier: 'pixel',
    category: 'coord3',
    params: [
      { name: 'amount', type: 'f32' },
      { name: 'axis', type: 'f32' },
    ],
  },
  {
    name: 'swirl',
    tier: 'pixel',
    category: 'coord3',
    params: [{ name: 'amount', type: 'f32' }],
  },
  {
    name: 'filmGrain',
    tier: 'pixel',
    category: 'color',
    params: [
      { name: 'amount', type: 'f32' },
      { name: 'speed', type: 'f32' },
    ],
  },
  {
    name: 'acesTonemap',
    tier: 'pixel',
    category: 'color',
    params: [{ name: 'exposure', type: 'f32' }],
  },
  {
    name: 'blend',
    tier: 'pixel',
    category: 'combine',
    params: [{ name: 'amount', type: 'f32' }],
  },
  {
    name: 'gradientMap',
    tier: 'pixel',
    category: 'color',
    params: [
      { name: 'lo', type: 'vec4' },
      { name: 'mid', type: 'vec4' },
      { name: 'hi', type: 'vec4' },
      { name: 'amount', type: 'f32' },
    ],
  },
  // 3D scalar field source: `float fx_prim_<name>(float3 p, ...params)`, hoisted like vnoise3/fbm3.
  {
    name: 'worley3',
    tier: 'pixel',
    category: 'field3',
    params: [
      { name: 'scale', type: 'f32' },
      { name: 'speed', type: 'f32' },
      { name: 'jitter', type: 'f32' },
    ],
  },
  {
    name: 'tintedEcho',
    tier: 'pixel',
    category: 'combine',
    params: [
      { name: 'amount', type: 'f32' },
      { name: 'tint', type: 'vec4' },
    ],
  },
  {
    name: 'chromaShift',
    tier: 'neighborhood',
    category: 'color',
    params: [
      { name: 'amount', type: 'f32' },
      { name: 'center', type: 'vec2' },
    ],
  },
  {
    name: 'pixelOutline',
    tier: 'neighborhood',
    category: 'color',
    params: [
      { name: 'pixelSize', type: 'f32' },
      { name: 'outlineColor', type: 'vec4' },
    ],
  },
  {
    name: 'osc',
    tier: 'pixel',
    category: 'source',
    params: [
      { name: 'freq', type: 'f32' },
      { name: 'sync', type: 'f32' },
      { name: 'offset', type: 'f32' },
    ],
  },
  {
    name: 'shape',
    tier: 'pixel',
    category: 'source',
    params: [
      { name: 'sides', type: 'f32' },
      { name: 'radius', type: 'f32' },
      { name: 'smoothing', type: 'f32' },
    ],
  },
  {
    name: 'mask',
    tier: 'pixel',
    category: 'combine',
    params: [],
  },
  {
    name: 'modulateRotate',
    tier: 'pixel',
    category: 'combineCoord',
    params: [
      { name: 'multiple', type: 'f32' },
      { name: 'offset', type: 'f32' },
    ],
  },
  {
    name: 'add',
    tier: 'pixel',
    category: 'combine',
    params: [{ name: 'amount', type: 'f32' }],
  },
  {
    name: 'color',
    tier: 'pixel',
    category: 'color',
    params: [
      { name: 'r', type: 'f32' },
      { name: 'g', type: 'f32' },
      { name: 'b', type: 'f32' },
      { name: 'a', type: 'f32' },
    ],
  },

  // Kernels: shader functions used inside multipass primitives (bloom, feedback). They are compiled
  // to GLSL + WGSL like every other entry, but are not registered as chainable primitives; the
  // primitive's expand() embeds them and adds a one-line fx_main per pass.
  {
    name: 'bloomBlurH',
    kernel: true,
    tier: 'neighborhood',
    category: 'color',
    params: [
      { name: 'threshold', type: 'f32' },
      { name: 'radius', type: 'f32' },
    ],
  },
  { name: 'bloomBlurV', kernel: true, tier: 'neighborhood', category: 'color', params: [{ name: 'radius', type: 'f32' }] },
  { name: 'bloomComposite', kernel: true, tier: 'pixel', category: 'combine', params: [{ name: 'intensity', type: 'f32' }] },
  { name: 'feedbackUv', kernel: true, tier: 'pixel', category: 'coord', params: [{ name: 'zoom', type: 'f32' }] },
  {
    name: 'feedbackTrail',
    kernel: true,
    tier: 'pixel',
    category: 'combine',
    params: [
      { name: 'prevUv', type: 'vec2' },
      { name: 'decay', type: 'f32' },
      { name: 'hueShift', type: 'f32' },
    ],
  },
];
