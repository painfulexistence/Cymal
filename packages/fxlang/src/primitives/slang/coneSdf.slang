// A cone standing on y: `radius` wide at the base, tapering to `topRadius` at the top (0 = a point),
// `halfHeight` tall each way from the centre.
float2 fx_prim_coneSdf(float3 p, float halfHeight, float radius, float topRadius, float matId) {
    float h = max(halfHeight, 0.0001);
    float2 q = float2(length(p.xz), p.y);
    float2 k1 = float2(topRadius, h);
    float2 k2 = float2(topRadius - radius, 2.0 * h);
    float2 ca = float2(q.x - min(q.x, (q.y < 0.0) ? radius : topRadius), abs(q.y) - h);
    float2 cb = q - k1 + k2 * clamp(dot(k1 - q, k2) / max(dot(k2, k2), 0.000001), 0.0, 1.0);
    float s = (cb.x < 0.0 && ca.y < 0.0) ? -1.0 : 1.0;
    return float2(s * sqrt(min(dot(ca, ca), dot(cb, cb))), matId);
}
