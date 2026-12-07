// Subtle animated horizontal CRT scanlines.
float4 fx_prim_scanlines(float4 c, float2 uv, float amount, float density, float speed) {
    float scan = 0.965 + 0.035 * sin(uv.y * density * 3.14159265 + fx_time * speed);
    float factor = lerp(1.0, scan, clamp(amount, 0.0, 1.0));
    return float4(c.rgb * factor, c.a);
}
