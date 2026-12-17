// Lambertian diffuse shading of a 2D normal field (RGB stays unbounded HDR until final output clamp).
float4 fx_prim_lambert(float3 n, float2 uv, float4 lightDir, float4 tint) {
    float3 l = normalize(lightDir.xyz + float3(0.0, 0.0001, 0.0));
    float ambient = clamp(lightDir.w, 0.0, 1.0);
    float diff = max(dot(normalize(n), l), 0.0);
    float3 rgb = tint.rgb * (ambient + (1.0 - ambient) * diff);
    return float4(rgb, clamp(tint.a, 0.0, 1.0));
}
