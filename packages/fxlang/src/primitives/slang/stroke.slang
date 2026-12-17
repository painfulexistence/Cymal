// Premultiplied stroke of a 2D SDF (RGB stays unbounded HDR until final output clamp).
float4 fx_prim_stroke(float d, float2 uv, float width, float4 color, float smoothing) {
    float e = max(smoothing, 0.0005);
    float hw = max(width, 0.0005) * 0.5;
    float m = (1.0 - smoothstep(hw - e, hw + e, abs(d))) * clamp(color.a, 0.0, 1.0);
    return float4(color.rgb * m, m);
}
