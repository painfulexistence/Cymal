// licensed with CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
// Donut
// by Painfulexistence
// https://github.com/painfulexistence
//
// 3D raymarched infinite torus tunnel with helical twist, wave distortion, and acid cosine palette.
float3 dn_palette(float t) {
    float3 a = float3(0.746, 0.815, 0.846);
    float3 b = float3(0.195, 0.283, 0.187);
    float3 c = float3(1.093, 1.417, 1.405);
    float3 d = float3(5.435, 2.400, 5.741);
    return a + b * cos(6.2831853 * (c * t + d));
}

float2 dn_rot2(float2 v, float angle) {
    float ca = cos(angle);
    float sa = sin(angle);
    return float2(v.x * ca - v.y * sa, v.x * sa + v.y * ca);
}

float2 dn_union(float2 a, float2 b) {
    return a.x < b.x ? a : b;
}

float2 dn_map(float3 p, float speed) {
    float3 q = p;
    q.z -= speed * fx_time;
    q = frac(q) - 0.5;
    float2 torusQ = float2(length(q.xz) - 0.1, q.y);
    float2 obj1 = float2(length(torusQ) - 0.075, 0.5);
    float2 obj2 = float2(length(p - float3(0.0, 0.0, 20.0)) - 4.0, 1.5);
    float2 plane1 = float2(abs(p.y + 5.0), 2.5);
    return dn_union(plane1, dn_union(obj1, obj2));
}

float3 dn_normal(float3 p, float speed) {
    float2 e = float2(0.01, 0.0);
    return normalize(float3(
        dn_map(p + e.xyy, speed).x - dn_map(p - e.xyy, speed).x,
        dn_map(p + e.yxy, speed).x - dn_map(p - e.yxy, speed).x,
        dn_map(p + e.yyx, speed).x - dn_map(p - e.yyx, speed).x
    ));
}

float4 fx_prim_donut(float2 uv, float speed, float twist, float wave, float acidFreq) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float aspect = res.x / res.y;
    float2 pUv = float2(uv.x - 0.5, 0.5 - uv.y) * float2(aspect, 1.0);

    float3 ro = float3(0.0, 0.0, 0.0);
    float3 rd = normalize(float3(pUv, 1.5));
    float3 lightPos = float3(0.0, 2.0, 10.5);
    float3 lightColor = float3(0.5, 0.5, 0.5);
    float3 skyColor = float3(0.835, 1.0, 1.0);

    const float MAX_DIST = 80.0;
    float dist = 0.1;
    float id = 0.0;
    float3 hitPos = ro;
    for (int i = 0; i < 96; i++) {
        float3 p = ro + rd * dist;
        p.xy = dn_rot2(p.xy, dist * twist);
        p.y += cos(5.2 * dist) * wave;

        float2 hit = dn_map(p, speed);
        dist += hit.x;
        id = hit.y;
        hitPos = p;
        if (hit.x <= 0.002 || dist > MAX_DIST) break;
    }

    float3 col = skyColor;
    if (dist <= MAX_DIST) {
        float3 norm = dn_normal(hitPos, speed);
        float3 lightDir = normalize(lightPos - hitPos);
        float diff = dist / MAX_DIST;
        float spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
        float fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
        float3 baseTint = id > 2.0
            ? float3(0.3, 0.6, 0.4)
            : (id > 1.0 ? float3(0.8, 0.3, 0.6) : float3(1.0, 0.8, 0.5));
        col = (diff * baseTint + pow(spec, 10.0) * fresnel) * lightColor;
        col += dn_palette(dist * acidFreq) * 0.75;
    }

    col = lerp(col, skyColor, 1.0 - exp(-0.0002 * dist * dist * dist));
    col = pow(max(col, float3(0.0, 0.0, 0.0)), float3(0.4545, 0.4545, 0.4545));
    return float4(clamp(col, float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0)), 1.0);
}
