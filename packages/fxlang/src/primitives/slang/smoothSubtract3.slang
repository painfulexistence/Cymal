// Carves the second 3D shape out of the first with a rounded seam `k` wide. Keeps the first's material.
float2 fx_prim_smoothSubtract3(float2 a, float2 b, float k) {
    float kk = max(k, 0.0001);
    float h = clamp(0.5 - 0.5 * (a.x + b.x) / kk, 0.0, 1.0);
    return float2(lerp(a.x, -b.x, h) + kk * h * (1.0 - h), a.y);
}
