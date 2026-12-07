// Cosine gradient palette remapping driven by input luminance.
float4 fx_prim_cosinePalette(float4 c, float2 uv, float amount, float shift, float freq) {
    float a = max(c.a, 0.0001);
    float3 rgb = c.rgb / a;
    float luma = dot(rgb, float3(0.299, 0.587, 0.114));
    float t = luma * freq + shift + fx_time * 0.08;
    float3 pal = float3(0.5, 0.5, 0.5) + float3(0.5, 0.5, 0.5) * cos(6.2831853 * (float3(t, t, t) + float3(0.0, 0.33, 0.67)));
    float3 mapped = lerp(rgb, pal * smoothstep(0.02, 0.25, luma), clamp(amount, 0.0, 1.0));
    return float4(mapped * c.a, c.a);
}
