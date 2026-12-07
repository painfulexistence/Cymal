// Radial RGB chromatic dispersion around center (neighborhood tier).
float4 fx_prim_chromaShift(float2 uv, float amount, float2 center) {
    float2 dir = uv - center;
    float rad = length(dir);
    float2 shift = (rad > 0.0001 ? dir / rad : float2(1.0, 0.0)) * amount;
    float4 centerSample = fx_sample_input(uv);
    float r = fx_sample_input(uv + shift).r;
    float b = fx_sample_input(uv - shift).b;
    return float4(r, centerSample.g, b, centerSample.a);
}
