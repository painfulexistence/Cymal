// bloom pass 3 (kernel): additive composite of the upstream image and the blurred bloom.
float4 fx_prim_bloomComposite(float4 base, float4 glow, float intensity) {
    float3 rgb = base.rgb + glow.rgb * intensity;
    float a = clamp(max(base.a, glow.a * intensity), 0.0, 1.0);
    return float4(rgb, a);
}
