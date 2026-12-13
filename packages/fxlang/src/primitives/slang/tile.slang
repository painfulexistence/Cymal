// Repeat the image in square cells `cellSize` screen heights across, centred on the screen centre:
// whatever is drawn at the centre appears in every cell. Aspect-preserving.
float2 fx_prim_tile(float2 uv, float cellSize) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float2 scaleVec = float2(res.x / res.y, 1.0);
    float c = max(cellSize, 0.001);
    float2 d = (uv - float2(0.5, 0.5)) * scaleVec;
    float2 cell = d - c * floor(d / c + 0.5);
    return float2(0.5, 0.5) + cell / scaleVec;
}
