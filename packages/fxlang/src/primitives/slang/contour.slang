// Contour lines of a scalar field, like an engraving or a topographic map: `bands` levels across
// 0..1, each drawn as a line `width` wide (a fraction of one band, 0..0.5), in `ink` over `paper`.
// `offset` shifts the levels, so animating it makes the lines flow uphill or down.
// Backs `contour` on SField2D. Line width follows the field's slope (steep = thin), as in a print.
float4 fx_prim_contour(float v, float2 uv, float bands, float width, float4 ink, float4 paper, float offset) {
    float f = frac(v * bands + offset);
    float d = min(f, 1.0 - f);
    float w = clamp(width, 0.001, 0.5);
    float line = 1.0 - smoothstep(w * 0.5, w, d);
    return float4(lerp(paper.rgb, ink.rgb, line), 1.0);
}
