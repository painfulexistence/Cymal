// feedback (kernel): hue-rotate and decay the previous frame, keep the brighter of it and the current one.
// `prevUv` is where `prev` was sampled; outside [0, 1] the trail is dropped.
float4 fx_feedback_rotate_hue(float4 col, float turns) {
    float a = col.a;
    if (a < 0.0001 || abs(turns) < 0.000001) return col;
    float3 rgb = col.rgb / a;
    float rad = turns * 6.28318530718;
    float c = cos(rad);
    float s = sin(rad);
    float r = rgb.r * (0.299 + 0.701 * c + 0.168 * s)
            + rgb.g * (0.587 - 0.587 * c + 0.330 * s)
            + rgb.b * (0.114 - 0.114 * c - 0.497 * s);
    float g = rgb.r * (0.299 - 0.299 * c - 0.328 * s)
            + rgb.g * (0.587 + 0.413 * c + 0.035 * s)
            + rgb.b * (0.114 - 0.114 * c + 0.292 * s);
    float b = rgb.r * (0.299 - 0.300 * c + 1.250 * s)
            + rgb.g * (0.587 - 0.588 * c - 1.050 * s)
            + rgb.b * (0.114 + 0.886 * c - 0.203 * s);
    float3 rotated = clamp(float3(r, g, b), float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0));
    return float4(rotated * a, a);
}

float4 fx_prim_feedbackTrail(float4 cur, float4 prev, float2 prevUv, float decay, float hueShift) {
    float inBounds = step(0.0, prevUv.x) * step(prevUv.x, 1.0) * step(0.0, prevUv.y) * step(prevUv.y, 1.0);
    float4 trail = fx_feedback_rotate_hue(prev * inBounds, hueShift) * clamp(decay, 0.0, 0.995);
    return float4(max(cur.rgb, trail.rgb), max(cur.a, trail.a));
}
