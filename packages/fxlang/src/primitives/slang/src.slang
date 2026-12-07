// Source primitive: samples the primary effect input at normalized UV.
float4 fx_prim_src(float2 uv) {
    return fx_sample_input(uv);
}
