// Aspect-preserving polar kaleidoscope fold around center.
float2 fx_prim_kaleid(float2 uv, float sides, float strength, float2 center) {
    float n = max(1.0, floor(sides + 0.5));
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float aspect = res.x / res.y;
    float2 scaleVec = float2(aspect, 1.0);
    float2 d = (uv - center) * scaleVec;
    float r = length(d);
    float a = atan2(d.y, d.x) + 3.14159265359;
    float seg = 6.28318530718 / n;
    float m = a - seg * floor(a / seg);
    float folded = abs(m - seg * 0.5);
    float2 kUv = center + float2(cos(folded), sin(folded)) * r / scaleVec;
    return lerp(uv, kUv, clamp(strength, 0.0, 1.0));
}
