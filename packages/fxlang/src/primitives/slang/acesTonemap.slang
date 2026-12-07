// Filmic ACES rational-polynomial tone mapping with exposure control.
float4 fx_prim_acesTonemap(float4 c, float2 uv, float exposure) {
    float a = max(c.a, 0.0001);
    float3 x = (c.rgb / a) * max(0.0, exposure);
    float3 mapped = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0));
    return float4(mapped * c.a, c.a);
}
