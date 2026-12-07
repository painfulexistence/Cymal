import type { FxPrimitiveDef } from '../types';

/** Reads the pass's main input texture (`$source` or previous pass target). */
export const srcPrimitive: FxPrimitiveDef = {
  name: 'src',
  tier: 'pixel',
  category: 'source',
  params: [],
  glsl: /* glsl */ `
vec4 fx_prim_src(vec2 uv) {
  return fx_sample_input(uv);
}
`,
  provenance: 'original',
};
