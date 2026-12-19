// ascii pass 2 with a font atlas (kernel): asciiPick, but the glyphs come from the atlas texture
// (font/asciiFontAtlas.ts describes its layout) instead of the stroke table. The cell's edges are
// reduced to the same 8 x 8 grid and compared with every line glyph's 8 x 8 mask, three lookups per
// glyph in the atlas's data column; the most similar glyph is kept (cosine similarity). A cell with
// too little edge, or that no glyph is similar enough to, gets one of the atlas's tone glyphs by how
// dark it is times `tone` (how bright, for a negative `tone`; 0 = no fill), lightest glyph first.
// The glyph's index goes out in red (index / 255), the similarity in green.
// `prev` and `stability` hold the previous frame's pick as in asciiPick.slang.
// fx_asciiFont_tex reads the atlas; the primitive defines it in front of this kernel.
static const float FX_ASCII_FONT_MIN_SIMILARITY = 0.45;

// One square of the grid: see fx_asciiPick_square in asciiPick.slang.
float3 fx_asciiFontPick_square(float2 uv, float2 size, float tall, float2 lo, float2 hi) {
    int taps = clamp(int(ceil(tall / 16.0)), 2, 6);
    float e = 0.0;
    float2 shade = float2(0.0, 0.0);
    for (int i = 0; i < taps * taps; i++) {
        float2 o = (float2(float(i % taps), float(i / taps)) + 0.5) / float(taps) - 0.5;
        float4 c = fx_sample_input(clamp(uv + o * size, lo, hi));
        e = max(e, c.r);
        shade += c.gb;
    }
    return float3(e, shade / float(taps * taps));
}

// Data block `part` (0..3) of glyph `glyph`, as bytes.
float3 fx_asciiFontPick_block(float glyph, float part) {
    float2 at = float2((16.0 + (part + 0.5) / 4.0) / 17.0, (glyph + 0.5) / 256.0);
    return floor(fx_asciiFont_tex(at).rgb * 255.0 + 0.5);
}

float4 fx_prim_asciiFontPick(float2 uv, float threshold, float tone, float cell, float aspect, float4 prev, float stability) {
    float2 grid = max(fx_resolution, float2(2.0, 2.0)) * float2(0.5, 0.5 * aspect);
    float2 cellSize = 1.0 / grid;
    float2 centre = (floor(uv * grid) + 0.5) * cellSize;
    float2 cellPx = float2(max(cell, 1.0), max(cell, 1.0) / max(aspect, 0.01));
    float2 inset = cellSize * 0.5 / cellPx;
    float2 lo = centre - cellSize * 0.5 + inset;
    float2 hi = centre + cellSize * 0.5 - inset;
    float t = max(threshold, 0.001);
    float e[64];
    float total = 0.0;
    float energy = 0.0;
    float2 shade = float2(0.0, 0.0);
    for (int i = 0; i < 64; i++) {
        float2 p = (float2(float(i % 8), float(i / 8)) + 0.5) / 8.0;
        float3 s = fx_asciiFontPick_square(centre + (p - 0.5) * cellSize, cellSize / 8.0, cellPx.y, lo, hi);
        e[i] = smoothstep(t * 0.5, t * 1.5, s.x);
        total += e[i];
        energy += e[i] * e[i];
        shade += s.yz;
    }
    float3 header = fx_asciiFontPick_block(0.0, 0.0);
    int lines = int(header.x);
    float tones = header.y;
    shade /= 64.0;
    float level = (tone >= 0.0 ? shade.x : shade.y) * abs(tone);
    float h = clamp(stability, 0.0, 1.0);
    float prevGlyph = floor(prev.r * 255.0 + 0.5);
    bool prevLine = h > 0.0 && prevGlyph > 0.5 && prevGlyph <= header.x;
    // tone level: 0 = no fill, 1..tones = the atlas's tone glyphs, each 0.7 / tones of level wide from 0.3
    float band = 0.7 / max(tones, 1.0);
    float k = (level >= 0.3 && tones > 0.5) ? 1.0 + min(floor((level - 0.3) / band), tones - 1.0) : 0.0;
    if (h > 0.0 && !prevLine && tones > 0.5) {
        float p = prevGlyph < 0.5 ? 0.0 : prevGlyph - header.x;
        if (p >= 0.0 && p <= tones) {
            float lo = p < 0.5 ? -1.0 : 0.3 + (p - 1.0) * band;
            float hi = p < 0.5 ? 0.3 : (p > tones - 0.5 ? 2.0 : 0.3 + p * band);
            if (level >= lo - 0.06 * h && level < hi + 0.06 * h) k = p;
        }
    }
    float toneGlyph = k < 0.5 ? 0.0 : header.x + k;
    float needed = 8.0 * 0.33 * (prevLine ? 1.0 - 0.5 * h : 1.0);
    if (total < needed) return float4(toneGlyph / 255.0, 0.0, 0.0, 1.0);

    float best = toneGlyph;
    float bestScore = FX_ASCII_FONT_MIN_SIMILARITY;
    float prevScore = 0.0;
    for (int glyph = 1; glyph <= lines; glyph++) {
        float match = 0.0;
        float ink = 0.0;
        for (int part = 0; part < 3; part++) {
            float3 rows = fx_asciiFontPick_block(float(glyph), float(part));
            for (int k = 0; k < 3; k++) {
                int row = part * 3 + k;
                if (row > 7) break;
                int bits = int(k == 0 ? rows.x : (k == 1 ? rows.y : rows.z));
                for (int x = 0; x < 8; x++) {
                    float on = float((bits >> x) & 1);
                    match += e[row * 8 + x] * on;
                    ink += on;
                }
            }
        }
        float score = match / sqrt(max(energy * ink, 0.000001));
        if (float(glyph) == prevGlyph) prevScore = score;
        if (score > bestScore) {
            bestScore = score;
            best = float(glyph);
        }
    }
    if (prevLine && prevScore >= FX_ASCII_FONT_MIN_SIMILARITY - 0.1 * h && prevScore + 0.1 * h >= bestScore) {
        best = prevGlyph;
        bestScore = prevScore;
    }
    return float4(best / 255.0, clamp(bestScore, 0.0, 1.0), 0.0, 1.0);
}
