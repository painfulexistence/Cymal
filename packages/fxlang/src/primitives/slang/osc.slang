// RGB sine-wave oscillator stripes advancing with time * sync.
float4 fx_prim_osc(float2 uv, float freq, float sync, float offset) {
    float phase = (uv.x - fx_time * sync) * freq;
    float r = 0.5 + 0.5 * sin(phase);
    float g = 0.5 + 0.5 * sin(phase + offset);
    float b = 0.5 + 0.5 * sin(phase + offset * 2.0);
    return float4(r, g, b, 1.0);
}
