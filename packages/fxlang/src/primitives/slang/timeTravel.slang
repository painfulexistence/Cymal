// licensed with CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
// Time Travel
// by Painfulexistence
// https://github.com/painfulexistence
//
// 3D raymarched infinite box-frame lattice + distant octahedron + twisted surreal tunnel.
float3 tt_palette(float t) {
    float3 a = float3(0.288, 0.303, 0.466);
    float3 b = float3(0.806, 0.664, 0.998);
    float3 c = float3(1.253, 0.992, 1.569);
    float3 d = float3(3.379, 3.574, 3.026);
    return a + b * cos(6.2831853 * (c * t + d));
}

float2 tt_rot2(float2 v, float angle) {
    float ca = cos(angle);
    float sa = sin(angle);
    return float2(v.x * ca - v.y * sa, v.x * sa + v.y * ca);
}

float tt_boxFrame(float3 p, float3 size, float e) {
    float3 d = abs(p) - size;
    float3 q = abs(d + e) - e;
    return min(
        min(
            length(max(float3(d.x, q.y, q.z), float3(0.0, 0.0, 0.0))) + min(max(d.x, max(q.y, q.z)), 0.0),
            length(max(float3(q.x, d.y, q.z), float3(0.0, 0.0, 0.0))) + min(max(q.x, max(d.y, q.z)), 0.0)
        ),
        length(max(float3(q.x, q.y, d.z), float3(0.0, 0.0, 0.0))) + min(max(q.x, max(q.y, d.z)), 0.0)
    );
}

float tt_octahedron(float3 p, float size) {
    p = abs(p);
    float m = p.x + p.y + p.z - size;
    float3 q;
    if (3.0 * p.x < m) q = p.xyz;
    else if (3.0 * p.y < m) q = p.yzx;
    else if (3.0 * p.z < m) q = p.zxy;
    else return m * 0.57735027;
    float k = clamp(0.5 * (q.z - q.y + size), 0.0, size);
    return length(float3(q.x, q.y - size + k, q.z - k));
}

float2 tt_union(float2 a, float2 b) {
    return a.x < b.x ? a : b;
}

float2 tt_map(float3 p, float speed) {
    float3 q = p;
    q.z -= speed * fx_time;
    q = frac(q) - 0.5;
    float2 obj1 = float2(tt_boxFrame(q, float3(0.1, 0.1, 0.1), 0.025), 0.5);
    float2 obj2 = float2(tt_octahedron(p - float3(0.0, 0.0, 20.0), 4.0), 1.5);
    float2 plane1 = float2(abs(p.y + 5.0), 2.5);
    return tt_union(plane1, tt_union(obj1, obj2));
}

float3 tt_normal(float3 p, float speed) {
    float2 e = float2(0.01, 0.0);
    return normalize(float3(
        tt_map(p + e.xyy, speed).x - tt_map(p - e.xyy, speed).x,
        tt_map(p + e.yxy, speed).x - tt_map(p - e.yxy, speed).x,
        tt_map(p + e.yyx, speed).x - tt_map(p - e.yyx, speed).x
    ));
}

float4 fx_prim_timeTravel(float2 uv, float speed, float twist, float wave, float acidFreq) {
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
        p.xy = tt_rot2(p.xy, dist * twist);
        p.y += sin(2.2 * dist) * wave;

        float2 hit = tt_map(p, speed);
        dist += hit.x;
        id = hit.y;
        hitPos = p;
        if (hit.x <= 0.002 || dist > MAX_DIST) break;
    }

    float3 col = skyColor;
    if (dist <= MAX_DIST) {
        float3 norm = tt_normal(hitPos, speed);
        float3 lightDir = normalize(lightPos - hitPos);
        float diff = dist / MAX_DIST;
        float spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
        float fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
        float3 baseTint = id > 2.0
            ? float3(0.3, 0.6, 0.4)
            : (id > 1.0 ? float3(0.8, 0.3, 0.6) : float3(1.0, 0.8, 0.5));
        col = (diff * baseTint + pow(spec, 10.0) * fresnel) * lightColor;
        col += tt_palette(dist * acidFreq) * 0.5;
    }

    col = lerp(col, float3(1.0, 1.0, 1.0), 1.0 - exp(-0.0001 * dist * dist * dist));
    col = pow(max(col, float3(0.0, 0.0, 0.0)), float3(0.4545, 0.4545, 0.4545));
    return float4(clamp(col, float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0)), 1.0);
}
