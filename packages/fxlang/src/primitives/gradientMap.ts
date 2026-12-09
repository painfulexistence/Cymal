import type { FxPrimitiveDef } from '../types';

/**
 * Gradient map: maps luminance onto three colour stops (shadow, mid, highlight) and mixes the result
 * over the input by `amount`. Shader body lives in `slang/gradientMap.slang`.
 */
export const gradientMapPrimitive: FxPrimitiveDef = {
  name: 'gradientMap',
  tier: 'pixel',
  category: 'color',
  params: [
    { name: 'lo', type: 'vec4', default: [0.02, 0.03, 0.08, 1.0] },
    { name: 'mid', type: 'vec4', default: [0.55, 0.35, 0.45, 1.0] },
    { name: 'hi', type: 'vec4', default: [1.0, 0.92, 0.78, 1.0] },
    { name: 'amount', type: 'f32', default: 1.0 },
  ],
  glsl: '', // filled from the compiled Slang source
  provenance: 'original',
};
