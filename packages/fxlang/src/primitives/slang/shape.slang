// Aspect-preserving centered regular n-gon SDF generator.
float4 fx_prim_shape(float2 uv, float sides, float radius, float smoothing) {
    float n = max(3.0, floor(sides + 0.5));
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float aspect = res.x / res.y;
    float2 p = (uv - float2(0.5, 0.5)) * float2(aspect, 1.0) * 2.0;
    float a = atan2(p.y, p.x);
    float seg = 6.28318530718 / n;
    float d = cos(floor(0.5 + a / seg) * seg - a) * length(p);
    float edge = max(0.001, smoothing);
    float v = 1.0 - smoothstep(radius, radius + edge, d);
    return float4(v, v, v, 1.0);
}
