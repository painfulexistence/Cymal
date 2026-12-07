import type { FxPrimitiveDef } from '../types';

/**
 * Dual-frequency animated 2D oscillator wave UV displacement.
 * Provenance: original.
 */
export const waveWarpPrimitive: FxPrimitiveDef = {
  name: 'waveWarp',
  tier: 'pixel',
  category: 'coord',
  params: [
    { name: 'amount', type: 'f32', default: 0.01 },
    { name: 'freqX', type: 'f32', default: 15.0 },
    { name: 'freqY', type: 'f32', default: 19.0 },
    { name: 'speed', type: 'f32', default: 1.0 },
  ],
  glsl: /* glsl */ `
vec2 fx_prim_waveWarp(vec2 uv, float amount, float freqX, float freqY, float speed) {
  float t = fx_time * speed;
  float w1 = sin(uv.y * freqX + t * 2.4) * cos(uv.x * (freqX * 0.733) - t * 1.7);
  float w2 = cos(uv.x * freqY + t * 1.9) * sin(uv.y * (freqY * 0.684) + t * 2.1);
  return uv + vec2(w1, w2) * amount;
}
`,
  provenance: 'original',
};
