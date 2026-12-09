// bloom pass 2 (kernel): 9-tap vertical Gaussian blur.
float4 fx_prim_bloomBlurV(float2 uv, float radius) {
    float stepY = radius / max(fx_resolution.y, 1.0);
    float4 acc = fx_sample_input(uv) * 0.2270270;
    acc += fx_sample_input(uv + float2(0.0, stepY * 1.0)) * 0.1945946;
    acc += fx_sample_input(uv - float2(0.0, stepY * 1.0)) * 0.1945946;
    acc += fx_sample_input(uv + float2(0.0, stepY * 2.0)) * 0.1216216;
    acc += fx_sample_input(uv - float2(0.0, stepY * 2.0)) * 0.1216216;
    acc += fx_sample_input(uv + float2(0.0, stepY * 3.0)) * 0.0540541;
    acc += fx_sample_input(uv - float2(0.0, stepY * 3.0)) * 0.0540541;
    acc += fx_sample_input(uv + float2(0.0, stepY * 4.0)) * 0.0162162;
    acc += fx_sample_input(uv - float2(0.0, stepY * 4.0)) * 0.0162162;
    return acc;
}
