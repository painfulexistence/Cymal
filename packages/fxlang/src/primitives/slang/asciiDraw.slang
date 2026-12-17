// ascii pass 3 (kernel): draws each cell's picked glyph. `src` is the upstream image, `pick` the pick
// pass at this pixel's cell (asciiCellUv), `cell` and `aspect` the cell's width in pixels and its
// width / height. `paper` goes over the image by its alpha, then the strokes in `ink`. Strokes are a
// twelfth of the cell height thick times `lineWidth` (at least 1 px), like type at that size.
// fx_prim_asciiGlyph is the glyph table kernel (asciiGlyph.slang), joined in by the primitive.
float4 fx_prim_asciiDraw(float4 src, float4 pick, float2 uv, float cell, float aspect, float lineWidth, float4 ink, float4 paper) {
    float2 texels = max(floor(fx_resolution * 2.0 / max(cell, 1.0) + 0.5), float2(2.0, 2.0));
    float2 grid = texels * float2(0.5, 0.5 * aspect);
    float2 cellPx = fx_resolution / grid;
    float glyph = floor(pick.r * 255.0 + 0.5);
    float halfWidth = max(lineWidth * cellPx.y / 24.0, 0.5);
    float d = fx_prim_asciiGlyph(frac(uv * grid), glyph, cellPx, 1.0);
    float stroke = glyph < 0.5 ? 0.0 : 1.0 - smoothstep(halfWidth - 0.5, halfWidth + 0.5, d);

    float pa = clamp(paper.a, 0.0, 1.0);
    float4 bg = float4(paper.rgb * pa, pa) + src * (1.0 - pa);
    float ia = clamp(ink.a, 0.0, 1.0) * stroke;
    return float4(ink.rgb * ia, ia) + bg * (1.0 - ia);
}
