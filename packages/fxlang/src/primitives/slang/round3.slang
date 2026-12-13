// Grows a 3D shape by `radius` and rounds its edges: a cuboid becomes a rounded box.
float2 fx_prim_round3(float2 d, float3 p, float radius) {
    return float2(d.x - radius, d.y);
}
