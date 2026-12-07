// licensed with CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
// Love Exposure
// by Painfulexistence
// https://github.com/painfulexistence
//
// Value-noise heightfield normal-map coloring with organic heartbeat pulse modulation.
float le_rand(float2 st, float t) {
    return frac(sin(dot(st, float2(12.9898, 78.233))) * t);
}

float le_vnoise(float2 p, float t) {
    float2 i = floor(p);
    float2 f = frac(p);
    float a = le_rand(i, t);
    float b = le_rand(i + float2(1.0, 0.0), t);
    float c = le_rand(i + float2(0.0, 1.0), t);
    float d = le_rand(i + float2(1.0, 1.0), t);
    float2 u = f * f * (3.0 - 2.0 * f);
    return lerp(lerp(a, b, u.x), lerp(c, d, u.x), u.y);
}

float4 fx_prim_loveExposure(float2 uv, float scale, float speed, float pulseAmp) {
    float t = (fx_time + 12.0) * speed;
    float2 pos = float2(uv.x, 1.0 - uv.y) * max(1.0, scale);

    float eps = 0.002;
    float nx = -(le_vnoise(pos + float2(eps, 0.0), t) - le_vnoise(pos - float2(eps, 0.0), t)) / (2.0 * eps);
    float nz = -(le_vnoise(pos + float2(0.0, eps), t) - le_vnoise(pos - float2(0.0, eps), t)) / (2.0 * eps);
    float3 norm = normalize(float3(nx, 1.0, nz));

    float3 col = norm.yzx + 0.5;
    float heartbeat = 1.5 + (atan(sin(fx_time * 3.14159265 * 2.47) * 3.0) / 3.14159265) * pulseAmp;
    col *= heartbeat;
    col = lerp(col, float3(1.0, 1.0, 1.0), 0.1);
    return float4(clamp(col, float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0)), 1.0);
}
