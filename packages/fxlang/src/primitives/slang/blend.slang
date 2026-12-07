// Linear blend between two chains: mix(a, b, amount).
float4 fx_prim_blend(float4 a, float4 b, float amount) {
    float t = clamp(amount, 0.0, 1.0);
    return float4(lerp(a.rgb, b.rgb, t), max(a.a, b.a * t));
}
