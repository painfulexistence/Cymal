// Premultiplied-alpha-safe YIQ hue rotation (amount in turns, 1.0 = 360deg).
float4 fx_prim_hue(float4 col, float2 uv, float amount) {
    float a = col.a;
    if (a < 0.0001) return col;
    float3 rgb = col.rgb / a;
    float rad = amount * 6.28318530718;
    float c = cos(rad);
    float s = sin(rad);
    float r = rgb.r * (0.299 + 0.701 * c + 0.168 * s)
            + rgb.g * (0.587 - 0.587 * c + 0.330 * s)
            + rgb.b * (0.114 - 0.114 * c - 0.497 * s);
    float g = rgb.r * (0.299 - 0.299 * c - 0.328 * s)
            + rgb.g * (0.587 + 0.413 * c + 0.035 * s)
            + rgb.b * (0.114 - 0.114 * c + 0.292 * s);
    float b = rgb.r * (0.299 - 0.300 * c + 1.250 * s)
            + rgb.g * (0.587 - 0.588 * c - 1.050 * s)
            + rgb.b * (0.114 + 0.886 * c - 0.203 * s);
    float3 rotated = clamp(float3(r, g, b), float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0));
    return float4(rotated * a, a);
}
