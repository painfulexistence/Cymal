// Optical tinted echo combine with highlight preservation.
float4 fx_prim_tintedEcho(float4 base, float4 echo, float amount, float4 tint) {
    float3 tinted = echo.rgb * tint.rgb;
    float3 mixed = max(base.rgb, base.rgb * 0.86 + tinted * amount);
    return float4(mixed, max(base.a, echo.a));
}
