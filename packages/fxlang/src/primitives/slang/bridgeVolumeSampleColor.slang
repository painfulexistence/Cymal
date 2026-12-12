// Bridge adapter for .volumeMarch() on a colour field: its rgb, with alpha as density.
// `fx_scene_color(p)` is a placeholder for the upstream V4Field3D, renamed per call site.
float4 fx_prim_bridgeVolumeSampleColor(float3 p) {
    return fx_scene_color(p);
}
