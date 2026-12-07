// Per-channel RGBA tint multiplier (premultiplied-alpha safe).
float4 fx_prim_color(float4 c, float2 uv, float r, float g, float b, float a) {
    return float4(c.rgb * float3(r, g, b) * a, c.a * a);
}
