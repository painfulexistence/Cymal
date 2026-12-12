// Capped cylinder along y, centred on the origin: `radius` wide, `halfHeight` tall each way.
// Returns (distance, matId) like the other 3D SDF sources.
float2 fx_prim_cylinderSdf(float3 p, float radius, float halfHeight, float matId) {
    float2 d = float2(length(p.xz) - radius, abs(p.y) - halfHeight);
    float dist = min(max(d.x, d.y), 0.0) + length(max(d, float2(0.0, 0.0)));
    return float2(dist, matId);
}
