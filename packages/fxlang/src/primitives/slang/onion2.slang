// A 2D shape's outline as a band `thickness` wide each side: a circle becomes a ring. Chain it again
// for nested rings.
float fx_prim_onion2(float d, float2 uv, float thickness) {
    return abs(d) - thickness;
}
