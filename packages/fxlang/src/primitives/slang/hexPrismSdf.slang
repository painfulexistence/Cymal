// A hexagonal column standing on y: `radius` to the middle of each side, `halfHeight` tall each way.
// Crystals, basalt columns, honeycomb cells.
float2 fx_prim_hexPrismSdf(float3 p, float radius, float halfHeight, float matId) {
    float3 k = float3(-0.8660254, 0.5, 0.57735);
    float3 a = abs(float3(p.x, p.z, p.y));
    float2 xy = a.xy - 2.0 * min(dot(k.xy, a.xy), 0.0) * k.xy;
    float2 d = float2(length(xy - float2(clamp(xy.x, -k.z * radius, k.z * radius), radius)) * sign(xy.y - radius),
        a.z - halfHeight);
    return float2(min(max(d.x, d.y), 0.0) + length(max(d, float2(0.0, 0.0))), matId);
}
