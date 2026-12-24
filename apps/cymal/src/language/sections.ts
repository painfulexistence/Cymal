/**
 * How Cymal's reference (LANGUAGE-REFERENCE.md) groups the names the editor documents, and which groups are provisional.
 *
 * Every documented name sits in exactly one group of its table; a test fails when a name is documented but not
 * grouped, or grouped but not documented. Stability is Cymal's promise, not the editor's, so it lives here.
 */

export interface Group {
  title: string;
  names: readonly string[];
  /** May still change before 1.0. */
  provisional?: boolean;
}

/** Functions called on their own. */
export const FUNCTION_GROUPS = [
  { title: 'Pattern constructors', names: ['s', 'sound', 'note', 'n', 'chord', 'pure', 'silence'] },
  { title: 'Combinators', names: ['stack', 'cat', 'slowcat', 'fastcat', 'arrange'] },
  { title: 'Tempo', names: ['setcps', 'setcpm'] },
  { title: 'Continuous signals', names: ['sine', 'cosine', 'saw', 'isaw', 'tri', 'perlin', 'rand'] },
] as const satisfies readonly Group[];

/** Methods on a pattern. */
export const METHOD_GROUPS = [
  { title: 'Sound and pitch', names: ['s', 'sound', 'n', 'note', 'bank', 'chord', 'voicing', 'scale', 'transpose', 'octave', 'add', 'sub', 'mul'] },
  { title: 'Level and stereo', names: ['gain', 'velocity', 'pan', 'orbit'] },
  { title: 'Filters', names: ['lpf', 'cutoff', 'lpq', 'resonance', 'hpf', 'bpf', 'lpenv', 'lpattack', 'lpdecay', 'vowel'] },
  { title: 'Space and distortion', names: ['room', 'size', 'roomsize', 'delay', 'delaytime', 'delayfeedback', 'distort', 'shape', 'crush', 'coarse'] },
  { title: 'Envelope and modulation', names: ['attack', 'decay', 'sustain', 'release', 'vib', 'vibmod', 'fm', 'fmh', 'fmdecay'] },
  { title: 'Sample playback', names: ['begin', 'end', 'speed', 'chop', 'clip', 'legato'] },
  { title: 'Timing and structure', names: ['slow', 'fast', 'density', 'early', 'late', 'struct', 'mask', 'rev', 'ply', 'arp', 'swingBy'] },
  { title: 'Signals and randomness', names: ['range', 'segment', 'every', 'sometimes', 'sometimesBy', 'degrade', 'degradeBy', 'off', 'jux'] },
  { title: 'Visual metadata', names: ['color'] },
] as const satisfies readonly Group[];

/** The visual half's globals and fields, by what they are for. Fields are written `m.energy`, `v.progress`, `s0.initImage`. */
export const VISUAL_GLOBAL_GROUPS = [
  { title: 'Program', names: ['time', 'speed', 'stitch', 'scene'] },
  { title: 'Images and video', names: ['s0', 's1', 's2', 's3', 's0.initImage', 's0.initVideo'] },
  {
    title: 'Music features',
    names: ['m', 'music', 'm.energy', 'm.bass', 'm.kick', 'm.snare', 'm.hat', 'm.melody', 'm.bpm', 'm.cycle', 'm.seconds'],
  },
  { title: 'Scene timing (inside `stitch`)', names: ['v', 'visual', 'v.progress', 'v.elapsed', 'v.duration'] },
  { title: 'Math', names: ['sin', 'cos', 'tan', 'abs', 'min', 'max', 'pow', 'sqrt', 'floor', 'ceil', 'round', 'exp', 'clamp', 'PI'] },
] as const satisfies readonly Group[];

/** Visual sources, called on their own. */
export const SOURCE_GROUPS = [
  { title: 'Colour (`Color2D`)', names: ['src', 'osc', 'particles', 'shape', 'solid', 'gradient'] },
  { title: '2D noise (`SField2D`)', names: ['vnoise', 'fbm', 'ridgedFbm', 'billowFbm', 'erodedFbm'] },
  {
    title: '2D shapes (`Sdf2D`)',
    names: ['circleSdf', 'boxSdf', 'roundedBoxSdf', 'polygonSdf', 'starSdf', 'segmentSdf', 'arcSdf', 'triangleSdf', 'ellipseSdf', 'heartSdf'],
  },
  {
    title: '3D shapes (`Sdf3D`)',
    names: [
      'sphereSdf', 'torusSdf', 'boxFrameSdf', 'cuboidSdf', 'octahedronSdf', 'cylinderSdf', 'planeSdf', 'capsuleSdf', 'coneSdf',
      'ellipsoidSdf', 'linkSdf', 'hexPrismSdf',
    ],
    provisional: true,
  },
  { title: '3D noise (`SField3D`)', names: ['vnoise3', 'worley3', 'fbm3'], provisional: true },
  { title: 'Flow fields', names: ['curl2', 'flow2', 'curl3', 'flow3'], provisional: true },
] as const satisfies readonly Group[];

/** Methods on a visual. */
export const VISUAL_METHOD_GROUPS = [
  { title: 'Output', names: ['out'] },
  { title: '2D and shared transforms', names: ['kaleid', 'tile', 'scale', 'rotate', 'translate', 'waveWarp', 'domainWarp'] },
  {
    title: '3D transforms',
    names: ['scrollZ', 'repeat', 'repeatZ', 'polarRepeat', 'mirrorX', 'mirrorY', 'mirrorZ', 'twist', 'swirl', 'waveY', 'bend', 'scroll'],
    provisional: true,
  },
  {
    title: 'Colour and post effects',
    names: [
      'hue', 'color', 'palette', 'gradientMap', 'scanlines', 'filmGrain', 'acesTonemap', 'chromaShift', 'pixelOutline', 'celShade',
      'ascii', 'bloom', 'feedback', 'heartbeat',
    ],
  },
  { title: '2D field and normal shading', names: ['contour', 'terrace', 'heightmapNormal', 'normalColor', 'lambert'] },
  { title: '2D shape rendering', names: ['shade', 'fill', 'stroke'] },
  { title: 'Shape modifiers', names: ['onion', 'round'] },
  { title: '3D volume and field modifiers', names: ['remap', 'colorize'], provisional: true },
  { title: '3D renderers', names: ['sphereMarch', 'march', 'heightMarch', 'volumeMarch'], provisional: true },
  { title: 'Blending', names: ['blend', 'add', 'mask', 'tintedEcho', 'modulateRotate'] },
  { title: 'Shape booleans', names: ['union', 'subtract', 'intersect', 'smoothUnion', 'smoothSubtract', 'smoothIntersect'] },
  { title: '3D surface warping', names: ['displace', 'texture', 'warp'], provisional: true },
] as const satisfies readonly Group[];

/** Every group title, for the translations of the reference. */
export type GroupTitle = (typeof FUNCTION_GROUPS)[number]['title'] | (typeof METHOD_GROUPS)[number]['title'] | (typeof VISUAL_GLOBAL_GROUPS)[number]['title'] | (typeof SOURCE_GROUPS)[number]['title'] | (typeof VISUAL_METHOD_GROUPS)[number]['title'];
