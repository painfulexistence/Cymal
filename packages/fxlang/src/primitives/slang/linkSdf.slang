// A chain link in the xy plane: a ring `radius` round, stretched `halfLength` each way along y,
// `thickness` thick.
float2 fx_prim_linkSdf(float3 p, float halfLength, float radius, float thickness, float matId) {
    float3 q = float3(p.x, max(abs(p.y) - halfLength, 0.0), p.z);
    return float2(length(float2(length(q.xy) - radius, q.z)) - thickness, matId);
}
