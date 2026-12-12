import type { FxPrimitiveDef } from '../types';

/**
 * Cel shading post-process: brightness quantized into `bands` flat steps (hue kept; spaced in
 * sqrt(brightness), only ever darkening, darkest band untouched) plus Sobel outlines where brightness
 * jumps hard. `neighborhood` tier: samples the 8 pixels `edgeWidth` px around each pixel.
 * Shader body lives in `slang/celShade.slang`. Provenance: original.
 */
export const celShadePrimitive: FxPrimitiveDef = {
  name: 'celShade',
  tier: 'neighborhood',
  category: 'color',
  params: [
    { name: 'bands', type: 'f32', default: 4.0 },
    { name: 'edge', type: 'f32', default: 1.0 },
    { name: 'edgeWidth', type: 'f32', default: 1.5 },
    { name: 'edgeColor', type: 'vec4', default: [0.03, 0.03, 0.05, 1.0] },
  ],
  glsl: '', // filled from the compiled Slang source
  provenance: 'original',
};
