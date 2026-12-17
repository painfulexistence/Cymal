// Shade a 2D SDF with fill, stroke, and outer glow (RGB stays unbounded HDR until final output clamp).
float4 fx_prim_shade(float d, float2 uv, float4 fill, float4 stroke, float strokeWidth, float glow, float smoothing) {
    float e = max(smoothing, 0.0005);
    float fillMask = (1.0 - smoothstep(-e, e, d)) * clamp(fill.a, 0.0, 1.0);
    float sw = max(strokeWidth, 0.0);
    float strokeMask = sw > 0.0001
        ? (1.0 - smoothstep(sw * 0.5 - e, sw * 0.5 + e, abs(d))) * clamp(stroke.a, 0.0, 1.0)
        : 0.0;
    float glowMask = glow > 0.0001
        ? exp(-max(d, 0.0) / max(glow, 0.001)) * 0.65 * clamp(fill.a, 0.0, 1.0)
        : 0.0;
    float3 rgb = fill.rgb * max(fillMask, glowMask);
    rgb = lerp(rgb, stroke.rgb, strokeMask);
    float a = clamp(max(max(fillMask, strokeMask), glowMask), 0.0, 1.0);
    return float4(rgb, a);
}
