// Cosine gradient over a scalar field: a + b * cos(2*pi*(c * v + d)), per channel in .rgb (.a unused).
// Backs `palette` on SField2D.
float4 fx_prim_paletteScalar(float v, float2 uv, float4 a, float4 b, float4 c, float4 d) {
    return float4(clamp(a.rgb + b.rgb * cos(6.2831853 * (c.rgb * v + d.rgb)), 0.0, 1.0), 1.0);
}
