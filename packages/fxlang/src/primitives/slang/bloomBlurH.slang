// bloom pass 1 (kernel): soft-knee luma bright extraction + 9-tap horizontal Gaussian blur.
float4 fx_bloom_bright(float4 c, float threshold) {
    float a = c.a;
    if (a < 0.0001) return float4(0.0, 0.0, 0.0, 0.0);
    float3 rgb = c.rgb / a;
    float luma = dot(rgb, float3(0.2126, 0.7152, 0.0722));
    float knee = smoothstep(threshold * 0.85, threshold + 0.25, luma);
    return float4(rgb * knee * a, a * knee);
}

float4 fx_prim_bloomBlurH(float2 uv, float threshold, float radius) {
    float stepX = radius / max(fx_resolution.x, 1.0);
    float4 acc = fx_bloom_bright(fx_sample_input(uv), threshold) * 0.2270270;
    acc += fx_bloom_bright(fx_sample_input(uv + float2(stepX * 1.0, 0.0)), threshold) * 0.1945946;
    acc += fx_bloom_bright(fx_sample_input(uv - float2(stepX * 1.0, 0.0)), threshold) * 0.1945946;
    acc += fx_bloom_bright(fx_sample_input(uv + float2(stepX * 2.0, 0.0)), threshold) * 0.1216216;
    acc += fx_bloom_bright(fx_sample_input(uv - float2(stepX * 2.0, 0.0)), threshold) * 0.1216216;
    acc += fx_bloom_bright(fx_sample_input(uv + float2(stepX * 3.0, 0.0)), threshold) * 0.0540541;
    acc += fx_bloom_bright(fx_sample_input(uv - float2(stepX * 3.0, 0.0)), threshold) * 0.0540541;
    acc += fx_bloom_bright(fx_sample_input(uv + float2(stepX * 4.0, 0.0)), threshold) * 0.0162162;
    acc += fx_bloom_bright(fx_sample_input(uv - float2(stepX * 4.0, 0.0)), threshold) * 0.0162162;
    return acc;
}
