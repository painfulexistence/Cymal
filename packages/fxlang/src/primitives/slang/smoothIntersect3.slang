// Keeps where both 3D shapes overlap, with a rounded seam `k` wide. Keeps the first's material.
float2 fx_prim_smoothIntersect3(float2 a, float2 b, float k) {
    float kk = max(k, 0.0001);
    float h = clamp(0.5 - 0.5 * (b.x - a.x) / kk, 0.0, 1.0);
    return float2(lerp(b.x, a.x, h) + kk * h * (1.0 - h), a.y);
}
