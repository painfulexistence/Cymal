// A 3D shape's surface as a shell `thickness` thick each side: hollow spheres, bubbles. Cut it open
// with .subtract() to see inside.
float2 fx_prim_onion3(float2 d, float3 p, float thickness) {
    return float2(abs(d.x) - thickness, d.y);
}
