// Bridge: Sdf3D -> colour, sphere tracing (.march() / .sphereMarch()).
// `fx_scene_sdf(p)` is a placeholder for the upstream SDF: (distance, matId). fxlang renames it, and
// this function, per call site when it compiles a script.
// The camera sits at the origin looking down +z. Lighting: (diffuse * material + spec) * lightColor,
// diffuse blending Lambert (with ambient) toward hit distance / maxDist by depthShade; material0..2
// colour hits with matId < 1, 1..2 and > 2. A cosine palette over dist * acidFreq adds at palGain.
// `sky` is the colour behind the scene at this pixel: the `.march({ sky })` chain evaluated at uv, or
// skyColor when none is given. Rays that miss show it, and fog blends into it.
// Per material (x, y, z = material0, 1, 2): `emissive` adds the material's colour unlit (lanterns,
// lamps, embers), and `translucency` lets light through thin parts: it measures how deep the view ray
// runs inside the surface and glows where that is shallow, strongest when the light is behind the
// object (ice, wax, paper, leaves). `shininess` is the specular exponent. `texture` shows the value a
// shape's `.texture()` wrote into the fraction of matId: positive toward white, negative darker and clearer.
float fx_bridge_pick(float4 v, float matId) {
    return matId > 2.0 ? v.z : (matId > 1.0 ? v.y : v.x);
}

float3 fx_bridge_sdf_normal(float3 p) {
    float2 e = float2(0.01, 0.0);
    return normalize(float3(
        fx_scene_sdf(p + e.xyy).x - fx_scene_sdf(p - e.xyy).x,
        fx_scene_sdf(p + e.yxy).x - fx_scene_sdf(p - e.yxy).x,
        fx_scene_sdf(p + e.yyx).x - fx_scene_sdf(p - e.yyx).x));
}

float4 fx_prim_bridgeSphereMarch(float2 uv, float maxSteps, float maxDist, float eps, float fog, float acidFreq,
    float4 sky, float stepScale, float4 palA, float4 palB, float4 palC, float4 palD, float palGain,
    float4 lightPos, float4 lightColor, float4 matA, float4 matB, float4 matC, float ambient, float depthShade,
    float4 translucency, float4 emissive, float shininess, float4 texAmount) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float aspect = res.x / res.y;
    float2 pUv = float2(uv.x - 0.5, 0.5 - uv.y) * float2(aspect, 1.0);
    float3 ro = float3(0.0, 0.0, 0.0);
    float3 rd = normalize(float3(pUv, 1.5));
    float dist = 0.1;
    float matId = 0.0;
    float3 hitPos = ro;
    int steps = clamp(int(floor(maxSteps + 0.5)), 1, 256);
    for (int i = 0; i < 256; i++) {
        if (i >= steps) break;
        float3 p = ro + rd * dist;
        float2 hit = fx_scene_sdf(p);
        dist += hit.x * clamp(stepScale, 0.05, 1.0);
        matId = hit.y;
        hitPos = p;
        if (hit.x <= eps || dist > maxDist) break;
    }
    float3 col = sky.rgb;
    if (dist <= maxDist) {
        float3 norm = fx_bridge_sdf_normal(hitPos);
        float3 lightDir = normalize(lightPos.xyz - hitPos);
        float lambert = clamp(dot(norm, lightDir), 0.0, 1.0);
        float diff = lerp(ambient + (1.0 - ambient) * lambert, dist / max(maxDist, 0.001), clamp(depthShade, 0.0, 1.0));
        float spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
        float fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
        float3 tint = matA.rgb;
        if (matId > 2.0) {
            tint = matC.rgb;
        } else if (matId > 1.0) {
            tint = matB.rgb;
        }
        // .texture(): the fraction of matId around the material's centre, -0.5..0.5, as -1..1
        float tx = fx_bridge_pick(texAmount, matId) * clamp((matId - floor(matId) - 0.5) * 2.0, -1.0, 1.0);
        tint = lerp(tint, float3(1.0, 1.0, 1.0), clamp(tx, 0.0, 1.0)) * (1.0 + 0.35 * max(tx, -1.0));
        col = (diff * tint + pow(spec, max(shininess, 1.0)) * fresnel) * lightColor.rgb;
        float tr = fx_bridge_pick(translucency, matId) * clamp(1.0 - tx, 0.0, 2.0);
        if (tr > 0.0) {
            float depth = 0.0;
            for (int j = 1; j <= 5; j++) {
                depth += clamp(-fx_scene_sdf(hitPos + rd * (0.06 * float(j))).x, 0.0, 1.0);
            }
            float through = exp(-depth * 1.2);
            float behind = pow(clamp(dot(rd, lightDir), 0.0, 1.0), 2.0);
            col += tr * through * (0.2 + 0.8 * behind) * tint * tint * lightColor.rgb;
        }
        col += fx_bridge_pick(emissive, matId) * tint;
        col += (palA.rgb + palB.rgb * cos(6.2831853 * (palC.rgb * (dist * acidFreq) + palD.rgb))) * palGain;
    }
    col = lerp(col, sky.rgb, 1.0 - exp(-max(fog, 0.0) * dist * dist * dist));
    col = pow(max(col, float3(0.0, 0.0, 0.0)), float3(0.4545, 0.4545, 0.4545));
    return float4(clamp(col, float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0)), 1.0);
}
