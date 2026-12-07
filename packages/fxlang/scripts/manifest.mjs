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
    name: 'cosinePalette',
    tier: 'pixel',
    category: 'color',
    params: [
      { name: 'amount', type: 'f32' },
      { name: 'shift', type: 'f32' },
      { name: 'freq', type: 'f32' },
    ],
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
    name: 'donut',
    tier: 'pixel',
    category: 'source',
    params: [
      { name: 'speed', type: 'f32' },
      { name: 'twist', type: 'f32' },
      { name: 'wave', type: 'f32' },
      { name: 'acidFreq', type: 'f32' },
    ],
  },
  {
    name: 'timeTravel',
    tier: 'pixel',
    category: 'source',
    params: [
      { name: 'speed', type: 'f32' },
      { name: 'twist', type: 'f32' },
      { name: 'wave', type: 'f32' },
      { name: 'acidFreq', type: 'f32' },
    ],
  },
  {
    name: 'summertime',
    tier: 'pixel',
    category: 'source',
    params: [
      { name: 'speed', type: 'f32' },
      { name: 'altitude', type: 'f32' },
      { name: 'fogDensity', type: 'f32' },
    ],
  },
  {
    name: 'loveExposure',
    tier: 'pixel',
    category: 'source',
    params: [
      { name: 'scale', type: 'f32' },
      { name: 'speed', type: 'f32' },
      { name: 'pulseAmp', type: 'f32' },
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
];
