// An ellipse `w` wide and `h` tall from the centre (approximate distance, exact on the edge).
float fx_prim_ellipseSdf(float2 uv, float w, float h) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float2 p = (uv - float2(0.5, 0.5)) * float2(res.x / res.y, -1.0) * 2.0;
    float2 ab = max(float2(w, h), float2(0.0001, 0.0001));
    float k0 = length(p / ab);
    float k1 = length(p / (ab * ab));
    return k0 * (k0 - 1.0) / max(k1, 0.000001);
}
