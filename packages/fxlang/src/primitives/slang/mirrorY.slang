// Mirrors a 3D shape across the floor plane y = 0: what is built above appears below too.
float3 fx_prim_mirrorY(float3 p) {
    return float3(p.x, abs(p.y), p.z);
}
