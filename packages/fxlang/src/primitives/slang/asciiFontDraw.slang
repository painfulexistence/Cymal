// ascii pass 3 with a font atlas (kernel): asciiDraw, but each cell's glyph is its tile of the atlas
// texture (font/asciiFontAtlas.ts describes the layout), a distance field that reaches 0 and 1 an
// eighth of the tile height from the outline. `lineWidth` 1 is the font's own weight; more thickens
// the strokes by a 24th of the cell height each.
// fx_asciiFont_tex reads the atlas; the primitive defines it in front of this kernel.
float4 fx_prim_asciiFontDraw(float4 block, float4 pick, float2 uv, float cell, float aspect, float lineWidth, float4 ink, float4 paper) {
    float2 texels = max(floor(fx_resolution * 2.0 / max(cell, 1.0) + 0.5), float2(2.0, 2.0));
    float2 grid = texels * float2(0.5, 0.5 * aspect);
    float2 cellPx = fx_resolution / grid;
    float glyph = floor(pick.r * 255.0 + 0.5);

    // tile size in atlas pixels, from the header: lookups stay half a pixel inside the tile
    float2 tile = floor(fx_asciiFont_tex(float2((16.0 + 1.5 / 4.0) / 17.0, 0.5 / 256.0)).rg * 255.0 + 0.5) * float2(4.0, 16.0);
    float2 margin = 0.5 / max(tile, float2(1.0, 1.0));
    float2 p = clamp(frac(uv * grid), margin, 1.0 - margin);
    float2 at = (float2(fmod(glyph, 16.0), floor(glyph / 16.0)) + p) / float2(17.0, 16.0);
    float d = (0.5 - fx_asciiFont_tex(at).r) * 0.25 * cellPx.y - (lineWidth - 1.0) * cellPx.y / 24.0;
    float stroke = glyph < 0.5 ? 0.0 : clamp(0.5 - d, 0.0, 1.0);

    float pa = clamp(paper.a, 0.0, 1.0);
    float ia = clamp(ink.a, 0.0, 1.0);
    float4 bg = float4(paper.rgb * pa, pa) + block * (1.0 - pa);
    float4 fg = float4(ink.rgb * ia, ia) + block * (1.0 - ia);
    return lerp(bg, fg, stroke);
}
