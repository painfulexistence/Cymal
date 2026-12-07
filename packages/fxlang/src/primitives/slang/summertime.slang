// licensed with CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
// Summertime
// by Painfulexistence
// https://github.com/painfulexistence
//
// Dreamy FBM heightfield terrain flight with Palette 3 pastel sky, rim lighting, and mist.
float st_hash(float2 p) {
    return frac(sin(dot(p, float2(34.2323, 12.3235))) * 43758.5453);
}

float st_vnoise(float2 p) {
    float2 i = floor(p);
    float2 f = frac(p);
    float a = st_hash(i);
    float b = st_hash(i + float2(1.0, 0.0));
    float c = st_hash(i + float2(0.0, 1.0));
    float d = st_hash(i + float2(1.0, 1.0));
    float2 u = f * f * (3.0 - 2.0 * f);
    return lerp(lerp(a, b, u.x), lerp(c, d, u.x), u.y);
}

float3 st_palette(float t) {
    float3 a = float3(0.420, 0.696, 0.625);
    float3 b = float3(0.791, 0.182, 0.271);
    float3 c = float3(0.368, 0.650, 0.103);
    float3 d = float3(0.913, 3.624, 0.320);
    return a + b * cos(6.2831853 * (c * t + d));
}

float st_terrain(float2 p, int octaves) {
    float h = 0.2;
    float weight = 1.2;
    float mult = 0.4;
    for (int i = 0; i < 10; i++) {
        if (i >= octaves) break;
        h += weight * st_vnoise(p * mult);
        weight *= 0.5;
        mult *= 2.0;
    }
    return h;
}

float3 st_normal(float3 p) {
    float e = 0.025;
    float hx = st_terrain(p.xz + float2(e, 0.0), 8) - st_terrain(p.xz - float2(e, 0.0), 8);
    float hz = st_terrain(p.xz + float2(0.0, e), 8) - st_terrain(p.xz - float2(0.0, e), 8);
    return normalize(float3(-hx, 2.0 * e, -hz));
}

float4 fx_prim_summertime(float2 uv, float speed, float altitude, float fogDensity) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float aspect = res.x / res.y;
    float2 pUv = float2(uv.x - 0.5, 0.5 - uv.y) * float2(aspect, 1.0);

    float zTravel = fx_time * speed;
    float3 ro = float3(0.0, altitude + sin(fx_time * 0.18) * 0.65, zTravel);
    float3 target = float3(0.0, 0.0, zTravel + 20.0);

    float3 forward = normalize(target - ro);
    float3 right = normalize(cross(forward, float3(0.0, 1.0, 0.0)));
    float3 up = normalize(cross(right, forward));
    float3 localRd = normalize(float3(pUv, 1.5));
    float3 rd = right * localRd.x + up * localRd.y + forward * localRd.z;

    float3 lightPos = float3(0.0, 10.0, zTravel + 10.5);
    float3 skyColor = st_palette(st_vnoise(pUv + float2(0.0, fx_time * 0.03)));

    const float MAX_DIST = 75.0;
    float dist = 0.2;
    bool hit = false;
    for (int i = 0; i < 72; i++) {
        float3 p = ro + rd * dist;
        float h = st_terrain(p.xz, 5);
        float d = p.y - h;
        if (d <= 0.015) {
            hit = true;
            break;
        }
        dist += max(0.08, d * 0.48);
        if (dist > MAX_DIST) break;
    }

    float3 col = skyColor;
    if (hit) {
        float3 pos = ro + rd * dist;
        float3 norm = st_normal(pos);
        float3 lightDir = normalize(lightPos - pos);
        float diff = clamp(dot(lightDir, norm), 0.0, 1.0);
        float spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
        float fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
        col = (diff * float3(0.3, 0.6, 0.4) + pow(spec, 10.0) * fresnel) * 0.5;
        col += fresnel * 0.4;
        col += st_palette(st_vnoise(pos.xz * 0.4) * dist * 0.25) * 0.72;
    }

    col = lerp(col, skyColor, 1.0 - exp(-fogDensity * dist * dist * dist));
    return float4(clamp(col, float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0)), 1.0);
}
