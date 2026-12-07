// Centered coordinate zoom (amount > 1 zooms in, < 1 zooms out).
float2 fx_prim_scale(float2 uv, float amount, float2 center) {
    float s = max(0.001, amount);
    return center + (uv - center) / s;
}
