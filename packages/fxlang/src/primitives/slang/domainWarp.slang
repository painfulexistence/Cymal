// Two-stage FBM value-noise domain warping for organic fluid UV distortion.
float dw_hash(float2 p) {
    float2 q = frac(p * float2(127.1, 311.7));
    q += dot(q, q + 19.19);
    return frac(q.x * q.y);
}

float dw_noise(float2 p) {
    float2 i = floor(p);
    float2 f = frac(p);
    float2 u = f * f * (3.0 - 2.0 * f);
    float a = dw_hash(i);
    float b = dw_hash(i + float2(1.0, 0.0));
    float c = dw_hash(i + float2(0.0, 1.0));
    float d = dw_hash(i + float2(1.0, 1.0));
    return lerp(lerp(a, b, u.x), lerp(c, d, u.x), u.y);
}

float dw_fbm(float2 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 3; i++) {
        v += amp * dw_noise(p);
        p = float2(0.8 * p.x - 0.6 * p.y, 0.6 * p.x + 0.8 * p.y) * 2.02;
        amp *= 0.5;
    }
    return v;
}

float2 fx_prim_domainWarp(float2 uv, float amount, float scale, float speed) {
    float t = fx_time * speed;
    float2 p = uv * max(0.5, scale);
    float2 q = float2(dw_fbm(p + float2(0.0, t)), dw_fbm(p + float2(5.2, -t * 0.8)));
    float2 r = float2(dw_fbm(p + 2.5 * q + float2(1.7, 9.2)), dw_fbm(p + 2.5 * q + float2(8.3, 2.8)));
    return uv + (r - 0.5) * amount;
}
