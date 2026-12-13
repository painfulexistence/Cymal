// A line from (x1, y1) to (x2, y2) with round ends, `width` thick each side. 2D SDF units: the frame
// is 2 tall, the centre is (0, 0), +y is up.
float fx_prim_segmentSdf(float2 uv, float x1, float y1, float x2, float y2, float width) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float2 p = (uv - float2(0.5, 0.5)) * float2(res.x / res.y, -1.0) * 2.0;
    float2 a = float2(x1, y1);
    float2 ba = float2(x2, y2) - a;
    float2 pa = p - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.000001), 0.0, 1.0);
    return length(pa - ba * h) - width;
}
