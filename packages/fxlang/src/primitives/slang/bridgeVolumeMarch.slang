// Bridge: 3D field -> colour, volume rendering (.volumeMarch()).
// `fx_volume_sample(p)` is a placeholder for the per-call sample adapter (rgb, density), renamed per call site.
// Fixed-step emission/absorption through a bounding sphere at the origin, front to back, with optional
// self-shadowing (a short march toward the light per sample). The camera orbits the origin at cameraDist;
// samples are multiplied by albedo.
float4 fx_prim_bridgeVolumeMarch(float2 uv, float steps, float lightSteps, float density, float bounds,
    float cameraDist, float orbit, float ambient, float4 lightDir, float4 albedo, float4 skyColor) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float2 pUv = float2(uv.x - 0.5, 0.5 - uv.y) * float2(res.x / res.y, 1.0);
    float ang = fx_time * orbit;
    float3 ro = float3(sin(ang), 0.0, -cos(ang)) * max(cameraDist, 0.001);
    float3 fw = normalize(-ro);
    float3 rt = normalize(cross(float3(0.0, 1.0, 0.0), fw));
    float3 up = cross(fw, rt);
    float3 rd = normalize(pUv.x * rt + pUv.y * up + 1.5 * fw);

    float radius = max(bounds, 0.001);
    float b = dot(ro, rd);
    float h2 = b * b - (dot(ro, ro) - radius * radius);
    if (h2 <= 0.0) return float4(skyColor.rgb, 1.0);
    float h = sqrt(h2);
    float t0 = max(-b - h, 0.0);
    float t1 = -b + h;
    if (t1 <= t0) return float4(skyColor.rgb, 1.0);

    int n = clamp(int(floor(steps + 0.5)), 1, 256);
    int nl = clamp(int(floor(lightSteps + 0.5)), 0, 32);
    float dt = (t1 - t0) / float(n);
    float lstep = radius / float(max(nl, 1));
    float3 lightL = normalize(lightDir.xyz + float3(0.0, 0.00001, 0.0));
    // Per-pixel start offset hides the banding of a coarse fixed step.
    float jitter = frac(sin(dot(uv * res, float2(12.9898, 78.233))) * 43758.5453);

    float3 col = float3(0.0, 0.0, 0.0);
    float trans = 1.0;
    for (int i = 0; i < 256; i++) {
        if (i >= n) break;
        float3 p = ro + rd * (t0 + (float(i) + jitter) * dt);
        float4 s = fx_volume_sample(p);
        float d = max(s.a, 0.0) * density;
        if (d > 0.0001) {
            float lightT = 1.0;
            if (nl > 0) {
                float acc = 0.0;
                for (int j = 0; j < 32; j++) {
                    if (j >= nl) break;
                    acc += max(fx_volume_sample(p + lightL * (lstep * (float(j) + 0.5))).a, 0.0);
                }
                lightT = exp(-acc * density * lstep);
            }
            float3 lit = s.rgb * albedo.rgb * (ambient + (1.0 - ambient) * lightT);
            float a = 1.0 - exp(-d * dt);
            col += trans * a * lit;
            trans *= 1.0 - a;
            if (trans < 0.01) break;
        }
    }
    return float4(clamp(col + trans * skyColor.rgb, float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0)), 1.0);
}
