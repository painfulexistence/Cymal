// Rotate UV around center by angle driven by the secondary chain's luminance.
float2 fx_prim_modulateRotate(float2 uv, float4 b, float multiple, float offset) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float aspect = res.x / res.y;
    float2 scaleVec = float2(aspect, 1.0);
    float luma = dot(b.rgb, float3(0.299, 0.587, 0.114));
    float a = offset + luma * multiple;
    float c = cos(a);
    float s = sin(a);
    float2 d = (uv - float2(0.5, 0.5)) * scaleVec;
    float2 rot = float2(d.x * c - d.y * s, d.x * s + d.y * c);
    return float2(0.5, 0.5) + rot / scaleVec;
}
