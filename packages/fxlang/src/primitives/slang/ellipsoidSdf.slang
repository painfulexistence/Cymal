// An ellipsoid with radii rx, ry, rz (approximate distance, exact on the surface): eggs, stones, drops.
float2 fx_prim_ellipsoidSdf(float3 p, float rx, float ry, float rz, float matId) {
    float3 r = max(float3(rx, ry, rz), float3(0.0001, 0.0001, 0.0001));
    float k0 = length(p / r);
    float k1 = length(p / (r * r));
    return float2(k0 * (k0 - 1.0) / max(k1, 0.000001), matId);
}
