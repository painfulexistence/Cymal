// ascii pass 3 (kernel): draws each cell's picked glyph. `block` is the cell's colour (the upstream
// image averaged around the cell centre), `pick` the pick pass at this pixel's cell (asciiCellUv),
// `cell` and `aspect` the cell's width in pixels and its width / height. The background is `paper`
// over the block by paper's alpha and the strokes `ink` over the block by ink's alpha, so a
// transparent paper shows the block around the characters and a transparent ink shows it through
// them. Strokes are a twelfth of the cell height thick times `lineWidth` (at least 1 px), like type at
// that size.
// fx_prim_asciiGlyph is the glyph table kernel (asciiGlyph.slang), joined in by the primitive.
float4 fx_prim_asciiDraw(float4 block, float4 pick, float2 uv, float cell, float aspect, float lineWidth, float4 ink, float4 paper) {
    float2 texels = max(floor(fx_resolution * 2.0 / max(cell, 1.0) + 0.5), float2(2.0, 2.0));
    float2 grid = texels * float2(0.5, 0.5 * aspect);
    float2 cellPx = fx_resolution / grid;
    float glyph = floor(pick.r * 255.0 + 0.5);
    float halfWidth = max(lineWidth * cellPx.y / 24.0, 0.5);
    float d = fx_prim_asciiGlyph(frac(uv * grid), glyph, cellPx, 1.0);
    float stroke = glyph < 0.5 ? 0.0 : 1.0 - smoothstep(halfWidth - 0.5, halfWidth + 0.5, d);

    float pa = clamp(paper.a, 0.0, 1.0);
    float ia = clamp(ink.a, 0.0, 1.0);
    float4 bg = float4(paper.rgb * pa, pa) + block * (1.0 - pa);
    float4 fg = float4(ink.rgb * ia, ia) + block * (1.0 - ia);
    return lerp(bg, fg, stroke);
}
