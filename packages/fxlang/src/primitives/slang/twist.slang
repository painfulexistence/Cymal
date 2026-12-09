// Twist about an axis (0 = x, 1 = y, 2 = z): the two other coordinates rotate by `amount` radians
// per unit along it. Not distance-preserving, so lower `.march({ stepScale })` for strong twists.
float3 fx_prim_twist(float3 p, float amount, float axis) {
    if (axis < 0.5) {
        float a = p.x * amount;
        float c = cos(a), s = sin(a);
        return float3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
    }
    if (axis < 1.5) {
        float a = p.y * amount;
        float c = cos(a), s = sin(a);
        return float3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
    }
    float a = p.z * amount;
    float c = cos(a), s = sin(a);
    return float3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}
