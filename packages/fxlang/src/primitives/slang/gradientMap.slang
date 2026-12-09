// Gradient map: luminance -> three colour stops (shadow, mid, highlight), mixed over the input by `amount`.
// Premultiplied-alpha safe. A general colour grade for scenes whose own shading has a fixed palette.
float4 fx_prim_gradientMap(float4 col, float2 uv, float4 lo, float4 mid, float4 hi, float amount) {
    float a = col.a;
    if (a < 0.0001) return col;
    float3 rgb = col.rgb / a;
    float l = clamp(dot(rgb, float3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
    float3 mapped = l < 0.5
        ? lerp(lo.rgb, mid.rgb, l * 2.0)
        : lerp(mid.rgb, hi.rgb, l * 2.0 - 1.0);
    return float4(lerp(rgb, mapped, clamp(amount, 0.0, 1.0)) * a, a);
}
