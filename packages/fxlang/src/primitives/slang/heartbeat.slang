// Pulsing brightness: gain + atan(sin(time * pi * rate) * 3) / pi * pulseAmp, then a `lift` toward white.
// `rate` is in half-cycles per second of `fx_time`; the atan squares the sine into a thump.
float4 fx_prim_heartbeat(float4 col, float2 uv, float pulseAmp, float rate, float gain, float lift) {
    float hb = gain + (atan(sin(fx_time * 3.14159265 * rate) * 3.0) / 3.14159265) * pulseAmp;
    float3 rgb = lerp(col.rgb * hb, float3(1.0, 1.0, 1.0), clamp(lift, 0.0, 1.0));
    return float4(clamp(rgb, 0.0, 1.0), col.a);
}
