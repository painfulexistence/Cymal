// Swirl: rotate x/y (about the view axis) by `amount` radians per unit of distance from the origin.
// Distant geometry spins more, so repeated scenes coil into a vortex. Lower `.march({ stepScale })` to match.
float3 fx_prim_swirl(float3 p, float amount) {
    float a = length(p) * amount;
    float c = cos(a), s = sin(a);
    return float3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
}
