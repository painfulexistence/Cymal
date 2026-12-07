// Aspect-preserving 2D rotation around center (angle in radians + optional speed * fx_time).
float2 fx_prim_rotate(float2 uv, float angle, float speed, float2 center) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float aspect = res.x / res.y;
    float2 scaleVec = float2(aspect, 1.0);
    float a = angle + speed * fx_time;
    float c = cos(a);
    float s = sin(a);
    float2 d = (uv - center) * scaleVec;
    float2 rot = float2(d.x * c - d.y * s, d.x * s + d.y * c);
    return center + rot / scaleVec;
}
