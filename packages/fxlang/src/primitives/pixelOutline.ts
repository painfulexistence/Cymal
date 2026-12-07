import type { FxPrimitiveDef } from '../types';

/**
 * Pixel-grid quantization with crisp 1-block alpha silhouette outline.
 * `neighborhood` tier: samples 4 cardinal neighbor blocks around the snapped UV.
 * Provenance: original.
 */
export const pixelOutlinePrimitive: FxPrimitiveDef = {
  name: 'pixelOutline',
  tier: 'neighborhood',
  category: 'color',
  params: [
    { name: 'pixelSize', type: 'f32', default: 5 },
    { name: 'outlineColor', type: 'vec4', default: [0.043, 0.027, 0.086, 0.92] },
  ],
  glsl: /* glsl */ `
vec4 fx_prim_pixelOutline(vec2 uv, float pixelSize, vec4 outlineColor) {
  float stepPx = max(1.0, pixelSize);
  vec2 res = max(fx_resolution, vec2(1.0));
  vec2 px = uv * res;
  vec2 snappedUv = (floor(px / stepPx) + 0.5) * stepPx / res;
  vec4 c = fx_sample_input(snappedUv);

  if (outlineColor.a > 0.01 && c.a < 0.35) {
    vec2 dx = vec2(stepPx / res.x, 0.0);
    vec2 dy = vec2(0.0, stepPx / res.y);
    float neighbor = max(
      max(fx_sample_input(snappedUv + dx).a, fx_sample_input(snappedUv - dx).a),
      max(fx_sample_input(snappedUv + dy).a, fx_sample_input(snappedUv - dy).a)
    );
    if (neighbor > 0.45) {
      float a = outlineColor.a;
      return vec4(outlineColor.rgb * a, a);
    }
  }

  if (c.a < 0.35) {
    return vec4(0.0);
  }
  return vec4(c.rgb / max(c.a, 0.001), 1.0);
}
`,
  provenance: 'original',
};
