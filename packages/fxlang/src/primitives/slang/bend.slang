// Bends a 3D shape around the z axis: `amount` radians of bend per unit along x (0 = straight).
// Bridges, ribbons, horns. Large bends shrink step sizes: lower stepScale if the surface tears.
float3 fx_prim_bend(float3 p, float amount) {
    float c = cos(amount * p.x);
    float s = sin(amount * p.x);
    return float3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}
