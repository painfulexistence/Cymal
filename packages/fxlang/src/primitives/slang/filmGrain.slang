// Animated organic film grain overlay.
float4 fx_prim_filmGrain(float4 c, float2 uv, float amount, float speed) {
    float frame = floor(fx_time * max(1.0, speed));
    float2 seed = uv * max(fx_resolution, float2(1.0, 1.0)) + float2(frame * 17.3, frame * 31.7);
    float n = frac(sin(dot(seed, float2(12.9898, 78.233))) * 43758.5453) - 0.5;
    float3 outRgb = clamp(c.rgb + float3(n * amount, n * amount, n * amount) * c.a, float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0));
    return float4(outRgb, c.a);
}
