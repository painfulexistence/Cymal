// Bridge adapter for .volumeMarch() on a scalar field: white, with the field as density.
// `fx_scene_field(p)` is a placeholder for the upstream SField3D, renamed per call site.
float4 fx_prim_bridgeVolumeSampleScalar(float3 p) {
    return float4(1.0, 1.0, 1.0, fx_scene_field(p));
}
