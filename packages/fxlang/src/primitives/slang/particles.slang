// Drifting particles: snow, rain, sparks, dust. Three layers at different depths (the near one larger,
// brighter and faster), each a grid of cells holding at most one particle at a hashed position.
// Motion: the field moves by (speedX, speedY) screen heights per second of fx_time (y up; negative
// speedY falls). `streak` stretches each particle along its motion (0 = round; rain is ~10).
// `twinkle` flickers brightness per particle (0 = steady). `seed` picks another field.
// The hash is integer PCG, so the field has no lattice pattern at any density.
uint fx_particles_pcg(uint v) {
    uint s = v * 747796405u + 2891336453u;
    uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
    return (w >> 22u) ^ w;
}

float4 fx_particles_hash(int2 cell, uint salt) {
    uint h = fx_particles_pcg(uint(cell.x) * 1597334677u ^ fx_particles_pcg(uint(cell.y) * 3812015801u + salt));
    uint h2 = fx_particles_pcg(h);
    return float4(float(h & 65535u), float(h >> 16u), float(h2 & 65535u), float(h2 >> 16u)) / 65535.0;
}

float4 fx_prim_particles(float2 uv, float density, float size, float speedX, float speedY, float streak,
    float twinkle, float seed) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float2 p = float2((uv.x - 0.5) * res.x / res.y, 0.5 - uv.y);
    float2 vel = float2(speedX, speedY);
    float speed = length(vel);
    float2 dir = speed > 0.00001 ? vel / speed : float2(0.0, -1.0);
    float sum = 0.0;
    for (int layer = 0; layer < 3; layer++) {
        float near = 1.0 / (1.0 + float(layer) * 0.7);
        float cells = max(density, 0.5) / near;
        float2 q = (p - vel * near * fx_time) * cells;
        int2 base = int2(floor(q));
        uint salt = uint(layer) * 2654435761u + uint(max(seed, 0.0)) * 40503u;
        // a particle's size and streak in cell units
        float r = max(size, 0.0002) * near * cells;
        float len = r * (1.0 + max(streak, 0.0));
        for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
                int2 c = base + int2(i, j);
                float4 h = fx_particles_hash(c, salt);
                float2 pos = float2(c) + 0.15 + 0.7 * h.xy;
                float2 d = q - pos;
                float along = dot(d, dir);
                float across = dot(d, float2(-dir.y, dir.x));
                float k = length(float2(along * r / max(len, 0.0001), across));
                float rr = r * (0.6 + 0.8 * h.z);
                float lit = smoothstep(rr, rr * 0.25, k);
                float flick = 1.0 - twinkle * (0.5 + 0.5 * sin(fx_time * (2.0 + 5.0 * h.w) + h.z * 40.0));
                sum += lit * (0.45 + 0.55 * h.w) * flick * (1.0 - 0.3 * float(layer));
            }
        }
    }
    sum = min(sum, 1.0);
    return float4(sum, sum, sum, 1.0);
}
