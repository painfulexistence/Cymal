// feedback (kernel): where to read the previous frame, zoomed about the centre.
float2 fx_prim_feedbackUv(float2 uv, float zoom) {
    return (uv - float2(0.5, 0.5)) / max(zoom, 0.001) + float2(0.5, 0.5);
}
