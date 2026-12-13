// Cuts the second 2D shape out of the first with a rounded seam `k` wide.
float fx_prim_smoothSubtract2(float a, float b, float k) {
    float kk = max(k, 0.0001);
    float h = clamp(0.5 - 0.5 * (a + b) / kk, 0.0, 1.0);
    return lerp(a, -b, h) + kk * h * (1.0 - h);
}
