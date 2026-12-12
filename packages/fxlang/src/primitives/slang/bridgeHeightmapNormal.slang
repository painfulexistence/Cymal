// Bridge: SField2D -> normal field (.heightmapNormal()). Central differences of the upstream height
// field `fx_scene_height(uv)` (a placeholder, renamed per call site), scaled by `strength`.
float3 fx_prim_bridgeHeightmapNormal(float2 uv, float eps, float strength) {
    float e = max(eps, 0.0001);
    float dx = (fx_scene_height(uv + float2(e, 0.0)) - fx_scene_height(uv - float2(e, 0.0))) / (2.0 * e);
    float dz = (fx_scene_height(uv + float2(0.0, e)) - fx_scene_height(uv - float2(0.0, e))) / (2.0 * e);
    return normalize(float3(-dx * strength, 1.0, -dz * strength));
}
