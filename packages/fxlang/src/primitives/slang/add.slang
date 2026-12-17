// Additive combine between two chains (RGB stays unbounded HDR until final output clamp).
float4 fx_prim_add(float4 a, float4 b, float amount) {
    float4 sum = a + b * amount;
    return float4(sum.rgb, clamp(sum.a, 0.0, 1.0));
}
