// Cel shading as a post-process (neighborhood tier).
// Brightness is quantized into `bands` flat steps while each pixel keeps its hue (the colour is
// rescaled, not replaced). Bands are spaced in sqrt(brightness), so dark tones get more of them, and a
// pixel only ever moves down to the floor of its band, never up: dark scenes stay dark. The darkest band
// is left as it is, so night detail survives. A Sobel filter on brightness, sampled `edgeWidth` pixels
// apart, draws `edgeColor` outlines only where brightness jumps hard (silhouettes, not noise or soft
// glows). `edge` scales the outline (0 = none).
float fx_celShade_luma(float4 c) {
    float3 rgb = c.rgb / max(c.a, 0.001);
    return dot(rgb, float3(0.2126, 0.7152, 0.0722));
}

float4 fx_prim_celShade(float2 uv, float bands, float edge, float edgeWidth, float4 edgeColor) {
    float4 c = fx_sample_input(uv);
    float a = c.a;
    if (a < 0.0001) return c;
    float3 rgb = c.rgb / a;

    float n = max(bands, 1.0);
    float l = dot(rgb, float3(0.2126, 0.7152, 0.0722));
    float g = sqrt(max(l, 0.0)) * n;
    float band = floor(g);
    if (band >= 1.0) {
        // A narrow smooth edge between bands keeps them from aliasing.
        float q = (band + smoothstep(0.9, 1.0, frac(g))) / n;
        rgb = clamp(rgb * (min(q * q, l) / max(l, 0.0001)), float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0));
    }

    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float2 dx = float2(max(edgeWidth, 0.5) / res.x, 0.0);
    float2 dy = float2(0.0, max(edgeWidth, 0.5) / res.y);
    float tl = fx_celShade_luma(fx_sample_input(uv - dx - dy));
    float tc = fx_celShade_luma(fx_sample_input(uv - dy));
    float tr = fx_celShade_luma(fx_sample_input(uv + dx - dy));
    float ml = fx_celShade_luma(fx_sample_input(uv - dx));
    float mr = fx_celShade_luma(fx_sample_input(uv + dx));
    float bl = fx_celShade_luma(fx_sample_input(uv - dx + dy));
    float bc = fx_celShade_luma(fx_sample_input(uv + dy));
    float br = fx_celShade_luma(fx_sample_input(uv + dx + dy));
    float gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
    float gy = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr);
    float e = smoothstep(0.3, 0.6, length(float2(gx, gy))) * clamp(edge, 0.0, 1.0) * clamp(edgeColor.a, 0.0, 1.0);
    rgb = lerp(rgb, edgeColor.rgb, e);
    return float4(rgb * a, a);
}
