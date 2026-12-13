// A heart `size` tall, centred on the screen.
float fx_prim_heartSdf(float2 uv, float size) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float2 p = (uv - float2(0.5, 0.5)) * float2(res.x / res.y, -1.0) * 2.0;
    float sz = max(size, 0.0001);
    float2 q = p / sz + float2(0.0, 0.55);
    q.x = abs(q.x);
    float d;
    if (q.y + q.x > 1.0) {
        d = length(q - float2(0.25, 0.75)) - 0.35355339;
    } else {
        float2 a = q - float2(0.0, 1.0);
        float2 b = q - 0.5 * max(q.x + q.y, 0.0);
        d = sqrt(min(dot(a, a), dot(b, b))) * sign(q.x - q.y);
    }
    return d * sz;
}
