import type { FxPrimitiveDef } from '../types';

/**
 * Radial RGB chromatic dispersion around `center`.
 * `neighborhood` tier: samples upstream R/G/B channels at radially offset UVs.
 * Provenance: original.
 */
export const chromaShiftPrimitive: FxPrimitiveDef = {
  name: 'chromaShift',
  tier: 'neighborhood',
  category: 'color',
  params: [
    { name: 'amount', type: 'f32', default: 0.004 },
    { name: 'center', type: 'vec2', default: [0.5, 0.5] },
  ],
  glsl: /* glsl */ `
vec4 fx_prim_chromaShift(vec2 uv, float amount, vec2 center) {
  vec2 dir = uv - center;
  float rad = length(dir);
  vec2 shift = (rad > 1e-4 ? dir / rad : vec2(1.0, 0.0)) * amount;
  vec4 centerSample = fx_sample_input(uv);
  float r = fx_sample_input(uv + shift).r;
  float b = fx_sample_input(uv - shift).b;
  return vec4(r, centerSample.g, b, centerSample.a);
}
`,
  provenance: 'original',
};
