// Pixel-grid quantization with crisp 1-block alpha silhouette outline (neighborhood tier).
float4 fx_prim_pixelOutline(float2 uv, float pixelSize, float4 outlineColor) {
    float stepPx = max(1.0, pixelSize);
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float2 px = uv * res;
    float2 snappedUv = (floor(px / stepPx) + 0.5) * stepPx / res;
    float4 c = fx_sample_input(snappedUv);

    if (outlineColor.a > 0.01 && c.a < 0.35) {
        float2 dx = float2(stepPx / res.x, 0.0);
        float2 dy = float2(0.0, stepPx / res.y);
        float neighbor = max(
            max(fx_sample_input(snappedUv + dx).a, fx_sample_input(snappedUv - dx).a),
            max(fx_sample_input(snappedUv + dy).a, fx_sample_input(snappedUv - dy).a)
        );
        if (neighbor > 0.45) {
            float a = outlineColor.a;
            return float4(outlineColor.rgb * a, a);
        }
    }

    if (c.a < 0.35) {
        return float4(0.0, 0.0, 0.0, 0.0);
    }
    return float4(c.rgb / max(c.a, 0.001), 1.0);
}
