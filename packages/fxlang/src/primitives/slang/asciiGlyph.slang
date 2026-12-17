// ascii (kernel): the glyph table, shared by the pick and draw passes.
// A glyph is up to 4 line segments in its cell: x runs 0..1 left to right, y runs 0..1 top to bottom,
// a segment is (x1, y1, x2, y2), and NONE fills the unused slots. Glyph 0 is the blank cell. The glyphs
// are the strokes Japanese ASCII art leans on (full-width punctuation, simple katakana, box pieces),
// drawn rather than taken from a font. The last three are the tone glyphs, which fill flat areas and
// are never matched against edges. To add a line glyph, insert a row before them, raise
// FX_ASCII_GLYPHS here and in asciiPick.slang, and make FX_ASCII_SEGS four times that long.
#define NONE float4(-1.0, 0.0, 0.0, 0.0)
static const int FX_ASCII_GLYPHS = 61;
static const float4 FX_ASCII_SEGS[244] = {
    NONE, NONE, NONE, NONE, // 0 blank
    float4(0.50, 0.00, 0.50, 1.00), NONE, NONE, NONE, // 1 │
    float4(0.10, 0.00, 0.10, 1.00), NONE, NONE, NONE, // 2 │ left edge
    float4(0.30, 0.00, 0.30, 1.00), NONE, NONE, NONE, // 3 │ left
    float4(0.70, 0.00, 0.70, 1.00), NONE, NONE, NONE, // 4 │ right
    float4(0.90, 0.00, 0.90, 1.00), NONE, NONE, NONE, // 5 │ right edge
    float4(0.00, 0.50, 1.00, 0.50), NONE, NONE, NONE, // 6 ─
    float4(0.00, 0.90, 1.00, 0.90), NONE, NONE, NONE, // 7 ＿
    float4(0.00, 0.10, 1.00, 0.10), NONE, NONE, NONE, // 8 ￣
    float4(0.00, 0.30, 1.00, 0.30), NONE, NONE, NONE, // 9 ‐ high
    float4(0.00, 0.70, 1.00, 0.70), NONE, NONE, NONE, // 10 ‐ low
    float4(0.00, 0.30, 1.00, 0.30), float4(0.00, 0.70, 1.00, 0.70), NONE, NONE, // 11 ＝
    float4(0.30, 0.00, 0.30, 1.00), float4(0.70, 0.00, 0.70, 1.00), NONE, NONE, // 12 ‖
    float4(0.00, 1.00, 1.00, 0.00), NONE, NONE, NONE, // 13 ／
    float4(0.00, 0.00, 1.00, 1.00), NONE, NONE, NONE, // 14 ＼
    float4(0.30, 1.00, 0.70, 0.00), NONE, NONE, NONE, // 15 / steep
    float4(0.30, 0.00, 0.70, 1.00), NONE, NONE, NONE, // 16 \ steep
    float4(0.00, 1.00, 0.40, 0.00), NONE, NONE, NONE, // 17 / steep left
    float4(0.60, 1.00, 1.00, 0.00), NONE, NONE, NONE, // 18 / steep right
    float4(0.00, 0.00, 0.40, 1.00), NONE, NONE, NONE, // 19 \ steep left
    float4(0.60, 0.00, 1.00, 1.00), NONE, NONE, NONE, // 20 \ steep right
    float4(0.00, 0.70, 1.00, 0.30), NONE, NONE, NONE, // 21 ｰ rising
    float4(0.00, 0.40, 1.00, 0.00), NONE, NONE, NONE, // 22 ｰ rising high
    float4(0.00, 1.00, 1.00, 0.60), NONE, NONE, NONE, // 23 ｰ rising low
    float4(0.00, 0.00, 1.00, 0.40), NONE, NONE, NONE, // 24 ｰ falling high
    float4(0.00, 0.60, 1.00, 1.00), NONE, NONE, NONE, // 25 ｰ falling low
    float4(0.00, 0.30, 1.00, 0.70), NONE, NONE, NONE, // 26 ｰ falling
    float4(0.00, 0.50, 0.50, 0.00), NONE, NONE, NONE, // 27 ／ upper-left half
    float4(0.50, 1.00, 1.00, 0.50), NONE, NONE, NONE, // 28 ／ lower-right half
    float4(0.50, 0.00, 1.00, 0.50), NONE, NONE, NONE, // 29 ＼ upper-right half
    float4(0.00, 0.50, 0.50, 1.00), NONE, NONE, NONE, // 30 ＼ lower-left half
    float4(0.75, 0.10, 0.60, 0.55), float4(0.60, 0.55, 0.20, 0.90), NONE, NONE, // 31 ノ
    float4(0.25, 0.30, 0.75, 0.70), NONE, NONE, NONE, // 32 ヽ
    float4(0.40, 0.35, 0.60, 0.60), NONE, NONE, NONE, // 33 丶
    float4(0.45, 0.30, 0.65, 0.08), NONE, NONE, NONE, // 34 ´
    float4(0.35, 0.08, 0.55, 0.30), NONE, NONE, NONE, // 35 ｀
    float4(0.30, 0.75, 0.20, 0.98), NONE, NONE, NONE, // 36 ，
    float4(0.25, 0.88, 0.27, 0.90), NONE, NONE, NONE, // 37 ．
    float4(0.35, 0.10, 0.90, 0.10), float4(0.35, 0.10, 0.35, 0.90), NONE, NONE, // 38 「
    float4(0.65, 0.10, 0.65, 0.90), float4(0.10, 0.90, 0.65, 0.90), NONE, NONE, // 39 」
    float4(0.20, 0.00, 0.20, 0.90), float4(0.20, 0.90, 1.00, 0.90), NONE, NONE, // 40 Ｌ
    float4(0.00, 0.10, 0.80, 0.10), float4(0.80, 0.10, 0.80, 1.00), NONE, NONE, // 41 ┐
    float4(0.75, 0.05, 0.25, 0.50), float4(0.25, 0.50, 0.75, 0.95), NONE, NONE, // 42 く
    float4(0.25, 0.05, 0.75, 0.50), float4(0.75, 0.50, 0.25, 0.95), NONE, NONE, // 43 〉
    float4(0.00, 0.90, 0.50, 0.20), float4(0.50, 0.20, 1.00, 0.90), NONE, NONE, // 44 へ
    float4(0.00, 0.10, 0.50, 0.80), float4(0.50, 0.80, 1.00, 0.10), NONE, NONE, // 45 ∨
    float4(0.40, 0.10, 0.05, 0.90), float4(0.60, 0.10, 0.95, 0.90), NONE, NONE, // 46 ハ
    float4(0.50, 0.05, 0.50, 0.40), float4(0.50, 0.40, 0.05, 0.95), float4(0.50, 0.40, 0.95, 0.95), NONE, // 47 人
    float4(0.10, 0.05, 0.50, 0.50), float4(0.90, 0.05, 0.50, 0.50), float4(0.50, 0.50, 0.50, 1.00), NONE, // 48 Ｙ
    float4(0.00, 0.10, 1.00, 0.10), float4(0.50, 0.10, 0.50, 1.00), NONE, NONE, // 49 Ｔ
    float4(0.00, 0.90, 1.00, 0.90), float4(0.50, 0.00, 0.50, 0.90), NONE, NONE, // 50 ┴
    float4(0.00, 0.50, 1.00, 0.50), float4(0.50, 0.00, 0.50, 1.00), NONE, NONE, // 51 ┼
    float4(0.70, 0.00, 0.40, 0.25), float4(0.40, 0.25, 0.40, 0.75), float4(0.40, 0.75, 0.70, 1.00), NONE, // 52 （
    float4(0.30, 0.00, 0.60, 0.25), float4(0.60, 0.25, 0.60, 0.75), float4(0.60, 0.75, 0.30, 1.00), NONE, // 53 ）
    float4(0.00, 0.50, 0.25, 0.20), float4(0.25, 0.20, 0.75, 0.20), float4(0.75, 0.20, 1.00, 0.50), NONE, // 54 ⌒
    float4(0.00, 0.50, 0.25, 0.80), float4(0.25, 0.80, 0.75, 0.80), float4(0.75, 0.80, 1.00, 0.50), NONE, // 55 ︶
    float4(0.20, 0.15, 0.35, 0.40), float4(0.85, 0.10, 0.70, 0.60), float4(0.70, 0.60, 0.30, 0.95), NONE, // 56 ソ
    float4(0.15, 0.20, 0.35, 0.35), float4(0.15, 0.90, 0.50, 0.80), float4(0.50, 0.80, 0.90, 0.35), NONE, // 57 ン
    float4(0.50, 0.85, 0.50, 0.86), NONE, NONE, NONE, // 58 tone ．
    float4(0.50, 0.35, 0.50, 0.36), float4(0.50, 0.72, 0.50, 0.73), NONE, NONE, // 59 tone ：
    float4(0.50, 0.35, 0.50, 0.36), float4(0.55, 0.68, 0.40, 0.92), NONE, NONE, // 60 tone ；
};

float fx_ascii_segDist(float2 p, float2 a, float2 b) {
    float2 ab = b - a;
    float2 ap = p - a;
    float t = clamp(dot(ap, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
    return length(ap - ab * t);
}

// Distance from `p` (0..1 in the cell) to the strokes of `glyph`, in the units of `size`, the cell's
// width and height; large for the blank glyph. With `snap` above 0, `size` is in pixels and stroke
// ends move to the centre of the pixel they fall in, so that thin horizontal and vertical strokes
// fill whole pixels instead of straddling two rows.
float fx_prim_asciiGlyph(float2 p, float glyph, float2 size, float snap) {
    int base = clamp(int(glyph + 0.5), 0, FX_ASCII_GLYPHS - 1) * 4;
    float2 last = floor(size) - 1.0;
    float d = 10000.0;
    for (int k = 0; k < 4; k++) {
        float4 s = FX_ASCII_SEGS[base + k];
        if (s.x >= 0.0) {
            float2 a = s.xy * size;
            float2 b = s.zw * size;
            if (snap > 0.0) {
                a = min(floor(a), last) + 0.5;
                b = min(floor(b), last) + 0.5;
            }
            d = min(d, fx_ascii_segDist(p * size, a, b));
        }
    }
    return d;
}
