// 3D cellular (Worley) noise, F1: distance from p to the nearest feature point (0 at a point, ~1 far away).
// One jittered point per unit cell; `jitter` 0 gives a regular grid, 1 fully random. Points drift along
// -y at `speed`. Sine-free hash (no precision banding on mobile GPUs).
float3 fx_worley3_hash(float3 p) {
    p = frac(p * float3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return frac((p.xxy + p.yxx) * p.zyx);
}

float fx_prim_worley3(float3 p, float scale, float speed, float jitter) {
    float3 q = p * max(scale, 0.001) - float3(0.0, fx_time * speed, 0.0);
    float3 cell = floor(q);
    float3 f = q - cell;
    float d = 8.0;
    for (int z = -1; z <= 1; z++) {
        for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
                float3 g = float3(float(x), float(y), float(z));
                float3 o = 0.5 + (fx_worley3_hash(cell + g) - 0.5) * clamp(jitter, 0.0, 1.0);
                float3 r = g + o - f;
                d = min(d, dot(r, r));
            }
        }
    }
    return sqrt(d);
}
