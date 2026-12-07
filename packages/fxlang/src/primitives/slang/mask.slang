// Mask primary chain by the luminance of the secondary chain.
float4 fx_prim_mask(float4 a, float4 b) {
    float m = dot(b.rgb, float3(0.299, 0.587, 0.114));
    return float4(a.rgb * m, a.a * m);
}
