// Bridge: SField2D -> colour, heightfield terrain (.heightMarch()).
// `fx_scene_height(xz)` is a placeholder for the upstream scalar field, renamed per call site.
// Height = 0.2 + field(xz * 0.08) * heightScale. The camera flies along +z at `speed` at `altitude`,
// bobbing by bobAmp at bobRate rad/s. Terrain: (lambert * groundColor + spec) * lightColor + rim * fresnel,
// plus a cosine palette over the field at palGain. The sky is that palette over the field, scrolled by skySpeed.
float3 fx_bridge_height_normal(float3 p, float heightScale) {
    float e = 0.025;
    float hx = (fx_scene_height((p.xz + float2(e, 0.0)) * 0.08) - fx_scene_height((p.xz - float2(e, 0.0)) * 0.08)) * heightScale;
    float hz = (fx_scene_height((p.xz + float2(0.0, e)) * 0.08) - fx_scene_height((p.xz - float2(0.0, e)) * 0.08)) * heightScale;
    return normalize(float3(-hx, 2.0 * e, -hz));
}

float4 fx_prim_bridgeHeightMarch(float2 uv, float maxSteps, float maxDist, float stepScale, float speed, float altitude,
    float fog, float heightScale, float bobAmp, float bobRate, float skySpeed, float4 palA, float4 palB, float4 palC,
    float4 palD, float palGain, float4 groundColor, float4 lightColor, float rim) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float aspect = res.x / res.y;
    float2 pUv = float2(uv.x - 0.5, 0.5 - uv.y) * float2(aspect, 1.0);
    float zTravel = fx_time * speed;
    float3 ro = float3(0.0, altitude + sin(fx_time * bobRate) * bobAmp, zTravel);
    float3 lookAt = float3(0.0, 0.0, zTravel + 20.0);
    float3 forward = normalize(lookAt - ro);
    float3 right = normalize(cross(forward, float3(0.0, 1.0, 0.0)));
    float3 up = normalize(cross(right, forward));
    float3 localRd = normalize(float3(pUv, 1.5));
    float3 rd = right * localRd.x + up * localRd.y + forward * localRd.z;
    float3 lightPos = float3(0.0, 10.0, zTravel + 10.5);
    float skyT = fx_scene_height(pUv * 0.5 + float2(0.0, fx_time * skySpeed));
    float3 skyColor = palA.rgb + palB.rgb * cos(6.2831853 * (palC.rgb * skyT + palD.rgb));
    float dist = 0.2;
    bool hit = false;
    int steps = clamp(int(floor(maxSteps + 0.5)), 1, 256);
    for (int i = 0; i < 256; i++) {
        if (i >= steps) break;
        float3 p = ro + rd * dist;
        float h = 0.2 + fx_scene_height(p.xz * 0.08) * heightScale;
        float d = p.y - h;
        if (d <= 0.015) {
            hit = true;
            break;
        }
        dist += max(0.08, d * clamp(stepScale, 0.1, 1.0));
        if (dist > maxDist) break;
    }
    float3 col = skyColor;
    if (hit) {
        float3 pos = ro + rd * dist;
        float3 norm = fx_bridge_height_normal(pos, heightScale);
        float3 lightDir = normalize(lightPos - pos);
        float diff = clamp(dot(lightDir, norm), 0.0, 1.0);
        float spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
        float fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
        col = (diff * groundColor.rgb + pow(spec, 10.0) * fresnel) * lightColor.rgb;
        col += float3(fresnel * rim, fresnel * rim, fresnel * rim);
        float palT = fx_scene_height(pos.xz * 0.032) * dist * 0.25;
        col += (palA.rgb + palB.rgb * cos(6.2831853 * (palC.rgb * palT + palD.rgb))) * palGain;
    }
    col = lerp(col, skyColor, 1.0 - exp(-max(fog, 0.0) * dist * dist * dist));
    return float4(clamp(col, float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0)), 1.0);
}
