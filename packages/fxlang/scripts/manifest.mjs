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
      { name: 'xMult', type: 'f32' },
      { name: 'yMult', type: 'f32' },
      { name: 'offsetX', type: 'f32' },
      { name: 'offsetY', type: 'f32' },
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
    name: 'translate2',
    tier: 'pixel',
    category: 'coord',
    params: [
      { name: 'x', type: 'f32' },
      { name: 'y', type: 'f32' },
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
  // Bridges: per-call-site renderers whose body calls the upstream chain through a placeholder
  // (`fx_scene_*`). The stub only lets slangc compile the file; fxlang renames the placeholder, the
  // bridge function and its helpers per call site (see src/primitives/bridgeShaders.ts).
  {
    name: 'bridgeSphereMarch',
    tier: 'pixel',
    category: 'bridge',
    placeholders: [{ name: 'fx_scene_sdf', stub: 'float2 fx_scene_sdf(float3 p) { return float2(length(p) - fx_time, p.x); }' }],
    params: [
      { name: 'maxSteps', type: 'f32' },
      { name: 'maxDist', type: 'f32' },
      { name: 'eps', type: 'f32' },
      { name: 'fog', type: 'f32' },
      { name: 'acidFreq', type: 'f32' },
      { name: 'sky', type: 'vec4' },
      { name: 'stepScale', type: 'f32' },
      { name: 'palA', type: 'vec4' },
      { name: 'palB', type: 'vec4' },
      { name: 'palC', type: 'vec4' },
      { name: 'palD', type: 'vec4' },
      { name: 'palGain', type: 'f32' },
      { name: 'lightPos', type: 'vec4' },
      { name: 'lightColor', type: 'vec4' },
      { name: 'matA', type: 'vec4' },
      { name: 'matB', type: 'vec4' },
      { name: 'matC', type: 'vec4' },
      { name: 'ambient', type: 'f32' },
      { name: 'depthShade', type: 'f32' },
    ],
  },
  {
    name: 'bridgeHeightMarch',
    tier: 'pixel',
    category: 'bridge',
    placeholders: [{ name: 'fx_scene_height', stub: 'float fx_scene_height(float2 p) { return sin(p.x + fx_time) * p.y; }' }],
    params: [
      { name: 'maxSteps', type: 'f32' },
      { name: 'maxDist', type: 'f32' },
      { name: 'stepScale', type: 'f32' },
      { name: 'speed', type: 'f32' },
      { name: 'altitude', type: 'f32' },
      { name: 'fog', type: 'f32' },
      { name: 'heightScale', type: 'f32' },
      { name: 'bobAmp', type: 'f32' },
      { name: 'bobRate', type: 'f32' },
      { name: 'skySpeed', type: 'f32' },
      { name: 'palA', type: 'vec4' },
      { name: 'palB', type: 'vec4' },
      { name: 'palC', type: 'vec4' },
      { name: 'palD', type: 'vec4' },
      { name: 'palGain', type: 'f32' },
      { name: 'groundColor', type: 'vec4' },
      { name: 'lightColor', type: 'vec4' },
      { name: 'rim', type: 'f32' },
    ],
  },
  {
    name: 'bridgeHeightmapNormal',
    tier: 'pixel',
    category: 'bridge',
    call: 'float4(fx_prim_bridgeHeightmapNormal(uv, $ARGS), 1.0)',
    placeholders: [{ name: 'fx_scene_height', stub: 'float fx_scene_height(float2 p) { return sin(p.x + fx_time) * p.y; }' }],
    params: [
      { name: 'eps', type: 'f32' },
      { name: 'strength', type: 'f32' },
    ],
  },
  {
    name: 'bridgeVolumeSampleScalar',
    tier: 'pixel',
    category: 'bridge',
    call: 'fx_prim_bridgeVolumeSampleScalar(float3(uv, fx_time))',
    placeholders: [{ name: 'fx_scene_field', stub: 'float fx_scene_field(float3 p) { return sin(p.x + fx_time) * p.y; }' }],
    params: [],
  },
  {
    name: 'bridgeVolumeSampleColor',
    tier: 'pixel',
    category: 'bridge',
    call: 'fx_prim_bridgeVolumeSampleColor(float3(uv, fx_time))',
    placeholders: [{ name: 'fx_scene_color', stub: 'float4 fx_scene_color(float3 p) { return float4(p, fx_time); }' }],
    params: [],
  },
  {
    name: 'bridgeVolumeMarch',
    tier: 'pixel',
    category: 'bridge',
    placeholders: [{ name: 'fx_volume_sample', stub: 'float4 fx_volume_sample(float3 p) { return float4(p, fx_time); }' }],
    params: [
      { name: 'steps', type: 'f32' },
      { name: 'lightSteps', type: 'f32' },
      { name: 'density', type: 'f32' },
      { name: 'bounds', type: 'f32' },
      { name: 'cameraDist', type: 'f32' },
      { name: 'orbit', type: 'f32' },
      { name: 'ambient', type: 'f32' },
      { name: 'lightDir', type: 'vec4' },
      { name: 'albedo', type: 'vec4' },
      { name: 'skyColor', type: 'vec4' },
    ],
  },
  // Sdf3D source: `float2 fx_prim_<name>(float3 p, ...params)` returning (distance, matId).
  {
    name: 'cylinderSdf',
    tier: 'pixel',
    category: 'sdf3',
    params: [
      { name: 'radius', type: 'f32' },
      { name: 'halfHeight', type: 'f32' },
      { name: 'matId', type: 'f32' },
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
    name: 'celShade',
    tier: 'neighborhood',
    category: 'color',
    params: [
      { name: 'bands', type: 'f32' },
      { name: 'edge', type: 'f32' },
      { name: 'edgeWidth', type: 'f32' },
      { name: 'edgeColor', type: 'vec4' },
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
