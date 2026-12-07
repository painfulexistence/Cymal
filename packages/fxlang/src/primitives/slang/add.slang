// Additive combine between two chains: clamp(a + b * amount, 0, 1).
float4 fx_prim_add(float4 a, float4 b, float amount) {
    float4 sum = a + b * amount;
    return clamp(sum, float4(0.0, 0.0, 0.0, 0.0), float4(1.0, 1.0, 1.0, 1.0));
}
