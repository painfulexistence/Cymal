// Ridged noise: fbm with each octave folded into sharp crests, like mountain ridges and canyons.
// Each octave is weighted by the one above, so ridges stay sharp and valleys stay smooth.
// Gradient noise (smooth, no grid bias). Same params as fbm; `seed` picks a different landscape.
float2 fx_rdg_grad(float2 i) {
    float2 q = frac(i * float2(127.1, 311.7));
    q += dot(q, q + 19.19);
    return float2(frac(q.x * q.y), frac(q.x + q.y)) * 2.0 - 1.0;
}

// value, d/dx, d/dy; value roughly -0.7..0.7
float3 fx_rdg_noise(float2 p) {
    float2 i = floor(p);
    float2 f = frac(p);
    float2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    float2 ga = fx_rdg_grad(i);
    float2 gb = fx_rdg_grad(i + float2(1.0, 0.0));
    float2 gc = fx_rdg_grad(i + float2(0.0, 1.0));
    float2 gd = fx_rdg_grad(i + float2(1.0, 1.0));
    float va = dot(ga, f);
    float vb = dot(gb, f - float2(1.0, 0.0));
    float vc = dot(gc, f - float2(0.0, 1.0));
    float vd = dot(gd, f - float2(1.0, 1.0));
    float v = va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * (va - vb - vc + vd);
    float2 dv = ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd)
        + du * (u.yx * (va - vb - vc + vd) + float2(vb, vc) - va);
    return float3(v, dv);
}

float fx_prim_ridgedFbm(float2 uv, float octaves, float gain, float lacunarity, float scale, float speed, float seed) {
    float2 p = uv * max(0.5, scale) + float2(0.0, fx_time * speed) + float2(seed * 37.17, seed * -19.83);
    float amp = 0.5;
    float total = 0.0;
    float norm = 0.0;
    float weight = 1.0;
    int count = clamp(int(floor(octaves + 0.5)), 1, 12);
    for (int i = 0; i < 12; i++) {
        if (i >= count) break;
        float3 n = fx_rdg_noise(p);
        float o = clamp(1.0 - abs(n.x) * 1.4, 0.0, 1.0);
        o = o * o * weight;
        weight = clamp(o * 2.0, 0.0, 1.0);
        total += amp * o;
        norm += amp;
        p = float2(0.8 * p.x - 0.6 * p.y, 0.6 * p.x + 0.8 * p.y) * max(1.0, lacunarity);
        amp *= clamp(gain, 0.05, 0.95);
    }
    return clamp(total / max(norm, 0.0001), 0.0, 1.0);
}
