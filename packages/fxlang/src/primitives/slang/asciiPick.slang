// ascii pass 2 (kernel): picks each cell's glyph. The target has two texels per cell width and every
// texel of a cell computes the same answer, so the draw pass can read it with a filtered lookup at the
// cell centre and still get the exact index, however the runtime rounds the target's size. `cell` and
// `aspect` are the cell's width in pixels and its width / height.
// The cell's edges are reduced to an 8 x 8 grid, then every line glyph's strokes are compared with it
// and the most similar one is kept (cosine similarity between the grid and the glyph's ink at the same
// points, both in the cell's own 0..1 coordinates). `threshold` is the edge strength that counts (see
// asciiEdge; 1 = a black-to-white step). A cell that holds less edge than a third of a line across it,
// or that no glyph is similar enough to, gets a tone glyph instead: none, `．`, `：` or `；` by how dark
// the cell is times `tone` (by how bright, for a negative `tone`; 0 = no fill).
// The glyph's index goes out in red (index / 255), the similarity in green.
// `prev` is this cell's pick from the previous frame and `stability` (0..1) how much it holds on, so a
// cell doesn't flicker between two glyphs that match almost equally, or across a threshold: a new
// line glyph must beat the previous one by `0.1 * stability`; a cell that had a line keeps it down to
// `1 - stability / 2` of the edge it needed and to `0.1 * stability` under the minimum similarity; a tone
// fill changes level only `0.06 * stability` past a boundary. 0 picks each frame afresh.
// fx_prim_asciiGlyph is the glyph table kernel (asciiGlyph.slang), joined in by the primitive.
static const int FX_ASCII_GLYPHS = 61;
static const int FX_ASCII_TONE_GLYPHS = 3;
static const float FX_ASCII_MIN_SIMILARITY = 0.45;

// One square of the grid (`size` across, centred on `uv`): its strongest edge, and its mean darkness
// and brightness. Lookups are at most two pixels apart, as `tall` (the cell height in pixels)
// requires, so that a one-pixel edge is not stepped over; they stay inside lo..hi, half a pixel
// within the cell, so that a neighbour's edge on the boundary is not picked up too.
float3 fx_asciiPick_square(float2 uv, float2 size, float tall, float2 lo, float2 hi) {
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

// Tone level 0 (no fill) to 3 for `level`, or `prevLevel` (-1: none) while `level` is within `margin`
// past its band.
float fx_asciiPick_toneLevel(float level, float prevLevel, float margin) {
    float k = level < 0.3 ? 0.0 : (level < 0.55 ? 1.0 : (level < 0.8 ? 2.0 : 3.0));
    if (prevLevel < 0.0 || margin <= 0.0) return k;
    float lo = prevLevel < 0.5 ? -1.0 : (prevLevel < 1.5 ? 0.3 : (prevLevel < 2.5 ? 0.55 : 0.8));
    float hi = prevLevel < 0.5 ? 0.3 : (prevLevel < 1.5 ? 0.55 : (prevLevel < 2.5 ? 0.8 : 2.0));
    return (level >= lo - margin && level < hi + margin) ? prevLevel : k;
}
float fx_asciiPick_toneGlyph(float2 shade, float tone, float prevLevel, float margin) {
    float level = (tone >= 0.0 ? shade.x : shade.y) * abs(tone);
    float k = fx_asciiPick_toneLevel(level, prevLevel, margin);
    return k < 0.5 ? 0.0 : float(FX_ASCII_GLYPHS - FX_ASCII_TONE_GLYPHS) + k - 1.0;
}

float4 fx_prim_asciiPick(float2 uv, float threshold, float tone, float cell, float aspect, float4 prev, float stability) {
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
        float3 s = fx_asciiPick_square(centre + (p - 0.5) * cellSize, cellSize / 8.0, cellPx.y, lo, hi);
        e[i] = smoothstep(t * 0.5, t * 1.5, s.x);
        total += e[i];
        energy += e[i] * e[i];
        shade += s.yz;
    }
    float h = clamp(stability, 0.0, 1.0);
    float first = float(FX_ASCII_GLYPHS - FX_ASCII_TONE_GLYPHS);
    float prevGlyph = floor(prev.r * 255.0 + 0.5);
    bool prevLine = h > 0.0 && prevGlyph > 0.5 && prevGlyph < first;
    // the previous tone level, when the cell had a tone fill (glyph 0 is level 0)
    float prevLevel = (h > 0.0 && !prevLine) ? (prevGlyph < 0.5 ? 0.0 : prevGlyph - first + 1.0) : -1.0;
    float toneGlyph = fx_asciiPick_toneGlyph(shade / 64.0, tone, prevLevel, 0.06 * h);
    float needed = 8.0 * 0.33 * (prevLine ? 1.0 - 0.5 * h : 1.0);
    if (total < needed) return float4(toneGlyph / 255.0, 0.0, 0.0, 1.0);

    float best = toneGlyph;
    float bestScore = FX_ASCII_MIN_SIMILARITY;
    float prevScore = 0.0;
    for (int glyph = 1; glyph < FX_ASCII_GLYPHS - FX_ASCII_TONE_GLYPHS; glyph++) {
        float match = 0.0;
        float inkEnergy = 0.0;
        for (int i = 0; i < 64; i++) {
            float2 p = (float2(float(i % 8), float(i / 8)) + 0.5) / 8.0;
            float ink = 1.0 - smoothstep(0.03, 0.22, fx_prim_asciiGlyph(p, float(glyph), float2(1.0, 1.0), 0.0));
            match += e[i] * ink;
            inkEnergy += ink * ink;
        }
        float score = match / sqrt(max(energy * inkEnergy, 0.000001));
        if (float(glyph) == prevGlyph) prevScore = score;
        if (score > bestScore) {
            bestScore = score;
            best = float(glyph);
        }
    }
    if (prevLine && prevScore >= FX_ASCII_MIN_SIMILARITY - 0.1 * h && prevScore + 0.1 * h >= bestScore) {
        best = prevGlyph;
        bestScore = prevScore;
    }
    return float4(best / 255.0, clamp(bestScore, 0.0, 1.0), 0.0, 1.0);
}
