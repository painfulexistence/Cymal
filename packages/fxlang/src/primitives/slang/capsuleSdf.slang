// A pill standing on y: a cylinder `halfHeight` tall each way with round ends, `radius` thick.
float2 fx_prim_capsuleSdf(float3 p, float halfHeight, float radius, float matId) {
    float3 q = float3(p.x, p.y - clamp(p.y, -halfHeight, halfHeight), p.z);
    return float2(length(q) - radius, matId);
}
