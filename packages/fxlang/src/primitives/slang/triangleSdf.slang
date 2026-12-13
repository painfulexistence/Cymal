// An equilateral triangle pointing up, `size` from the centre to each corner.
float fx_prim_triangleSdf(float2 uv, float size) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float2 p = (uv - float2(0.5, 0.5)) * float2(res.x / res.y, -1.0) * 2.0;
    float r = max(size, 0.0001) * 0.5;
    float k = 1.7320508;
    p.x = abs(p.x) - r * k;
    p.y = p.y + r;
    if (p.x + k * p.y > 0.0) p = float2(p.x - k * p.y, -k * p.x - p.y) * 0.5;
    p.x -= clamp(p.x, -2.0 * r * k, 0.0);
    return -length(p) * sign(p.y);
}
