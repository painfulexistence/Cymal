// Cosine gradient (a + b * cos(2*pi*(c * t + d))) driven by the input's luminance, mixed in by `amount`.
// The old freq / shift params are c (scale) and d (offset); time drift is a dynamic `d`.
// a, b, c, d are per-channel in .rgb (.a unused).
float4 fx_prim_palette(float4 col, float2 uv, float4 a, float4 b, float4 c, float4 d, float amount) {
    float alpha = max(col.a, 0.0001);
    float3 rgb = col.rgb / alpha;
    float luma = dot(rgb, float3(0.299, 0.587, 0.114));
    float3 pal = clamp(a.rgb + b.rgb * cos(6.2831853 * (c.rgb * luma + d.rgb)), 0.0, 1.0);
    // Near-black stays black, as in the original shader (the palette fades in over luma 0.02..0.25).
    float3 mapped = lerp(rgb, pal * smoothstep(0.02, 0.25, luma), clamp(amount, 0.0, 1.0));
    return float4(mapped * col.a, col.a);
}
