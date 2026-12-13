// Mirrors a 3D shape front to back across z = 0.
float3 fx_prim_mirrorZ(float3 p) {
    return float3(p.x, p.y, abs(p.z));
}
