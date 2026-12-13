// Part of a ring: `radius` from the centre, `width` thick each side, covering `sweep` of the full
// circle (0..1), centred on `angle` radians (0 = the top, clockwise). Round ends.
float fx_prim_arcSdf(float2 uv, float radius, float sweep, float width, float angle) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float2 p = (uv - float2(0.5, 0.5)) * float2(res.x / res.y, -1.0) * 2.0;
    float c = cos(angle);
    float s = sin(angle);
    p = float2(c * p.x - s * p.y, s * p.x + c * p.y);
    p.x = abs(p.x);
    float ta = clamp(sweep, 0.0, 1.0) * 3.14159265;
    float2 sc = float2(sin(ta), cos(ta));
    float d = (sc.y * p.x > sc.x * p.y) ? length(p - sc * radius) : abs(length(p) - radius);
    return d - width;
}
