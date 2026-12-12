// Zoom about (offsetX, offsetY), Hydra's scale(amount, xMult, yMult, offsetX, offsetY):
// amount > 1 zooms in, < 1 zooms out; xMult / yMult stretch one axis.
float2 fx_prim_scale(float2 uv, float amount, float xMult, float yMult, float offsetX, float offsetY) {
    float2 c = float2(offsetX, offsetY);
    float sx = amount * xMult;
    float sy = amount * yMult;
    sx = abs(sx) < 0.001 ? 0.001 : sx;
    sy = abs(sy) < 0.001 ? 0.001 : sy;
    return c + (uv - c) / float2(sx, sy);
}
