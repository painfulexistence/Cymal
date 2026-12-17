// Premultiplied fill of a 2D SDF (RGB stays unbounded HDR until final output clamp).
float4 fx_prim_fill(float d, float2 uv, float4 color, float smoothing) {
    float e = max(smoothing, 0.0005);
    float m = (1.0 - smoothstep(-e, e, d)) * clamp(color.a, 0.0, 1.0);
    return float4(color.rgb * m, m);
}
