// Constant RGBA colour source (RGB stays unbounded HDR until final output clamp).
float4 fx_prim_solid(float2 uv, float r, float g, float b, float a) {
    return float4(r, g, b, clamp(a, 0.0, 1.0));
}
