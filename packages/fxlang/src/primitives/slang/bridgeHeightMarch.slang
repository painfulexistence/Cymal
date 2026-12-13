// Bridge: SField2D -> colour, heightfield terrain (.heightMarch()).
// `fx_scene_height(xz)` is a placeholder for the upstream scalar field, renamed per call site.
// Height = 0.2 + field(xz * 0.08) * heightScale. The camera flies along +z at `speed` at `altitude`,
// bobbing by bobAmp at bobRate rad/s. Terrain: (lambert * groundColor + spec) * lightColor + rim * fresnel,
// plus a cosine palette over the field at palGain. The sky is that palette over the field, scrolled by skySpeed.
// The camera's position is fx_time * speed along +z, so keep speed constant: a speed that changes with the
// music jumps the camera. yaw turns the view left or right while flying straight (radians; safe to
// animate); pitch tilts it up (+) or down (-) from the default.
// Land colour by height and slope: rockColor where the slope (1 - normal.y) passes rockSlope (0 = off),
// snowColor above snowLine, and a flat sea of waterColor at waterLevel that mirrors the sky.
// skyPalette (0..1) mixes the palette sky toward a plain gradient from skyHorizon to skyTop; ambient lifts
// the side away from the light. The defaults (rockSlope 0, snowLine 1000, waterLevel -1000, skyPalette 1,
// ambient 0) leave the terrain as before. detailAmount adds finer noise to the shading only (0 = off),
// detailScale features per world unit.
float2 fx_bridge_height_grad(float2 i) {
    float2 q = frac(i * float2(127.1, 311.7));
    q += dot(q, q + 19.19);
    return float2(frac(q.x * q.y), frac(q.x + q.y)) * 2.0 - 1.0;
}

// The slope (d/dx, d/dz) of a gradient noise at p, for surface detail that only shades.
float2 fx_bridge_height_noise_slope(float2 p) {
    float2 i = floor(p);
    float2 f = frac(p);
    float2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    float2 ga = fx_bridge_height_grad(i);
    float2 gb = fx_bridge_height_grad(i + float2(1.0, 0.0));
    float2 gc = fx_bridge_height_grad(i + float2(0.0, 1.0));
    float2 gd = fx_bridge_height_grad(i + float2(1.0, 1.0));
    float va = dot(ga, f);
    float vb = dot(gb, f - float2(1.0, 0.0));
    float vc = dot(gc, f - float2(0.0, 1.0));
    float vd = dot(gd, f - float2(1.0, 1.0));
    return ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd)
        + du * (u.yx * (va - vb - vc + vd) + float2(vb, vc) - va);
}

// Normal from the height field, plus `detailAmount` of finer noise (rock grain, scree) that changes
// only the shading, not the shape: more octaves without more march steps. Fades with distance so far
// slopes do not shimmer.
float3 fx_bridge_height_normal(float3 p, float heightScale, float detailAmount, float detailScale, float dist, float pixel) {
    float e = 0.025;
    float hx = (fx_scene_height((p.xz + float2(e, 0.0)) * 0.08) - fx_scene_height((p.xz - float2(e, 0.0)) * 0.08)) * heightScale;
    float hz = (fx_scene_height((p.xz + float2(0.0, e)) * 0.08) - fx_scene_height((p.xz - float2(0.0, e)) * 0.08)) * heightScale;
    float2 slope = float2(hx, hz) / (2.0 * e);
    float fade = max(detailAmount, 0.0) * exp(-dist * 0.06);
    if (fade > 0.0001) {
        float2 q = p.xz * max(detailScale, 0.01);
        float amp = 0.5;
        float freq = max(detailScale, 0.01);
        float2 g = float2(0.0, 0.0);
        for (int k = 0; k < 4; k++) {
            // Drop an octave once its features shrink to a few pixels: smaller ones only shimmer.
            float lod = clamp(1.0 - freq * pixel * 4.0, 0.0, 1.0);
            g += amp * freq * lod * fx_bridge_height_noise_slope(q);
            q = float2(0.8 * q.x - 0.6 * q.y, 0.6 * q.x + 0.8 * q.y) * 2.03;
            freq *= 2.03;
            amp *= 0.5;
        }
        slope += g * fade / max(detailScale, 0.01);
    }
    return normalize(float3(-slope.x, 1.0, -slope.y));
}

float4 fx_prim_bridgeHeightMarch(float2 uv, float maxSteps, float maxDist, float stepScale, float speed, float altitude,
    float fog, float heightScale, float bobAmp, float bobRate, float skySpeed, float4 palA, float4 palB, float4 palC,
    float4 palD, float palGain, float4 groundColor, float4 lightColor, float rim, float yaw, float pitch,
    float waterLevel, float4 waterColor, float snowLine, float4 snowColor, float rockSlope, float4 rockColor,
    float skyPalette, float4 skyTop, float4 skyHorizon, float ambient, float detailAmount, float detailScale, float sunElevation, float sunAzimuth) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float aspect = res.x / res.y;
    float2 pUv = float2(uv.x - 0.5, 0.5 - uv.y) * float2(aspect, 1.0);
    float zTravel = fx_time * speed;
    float3 dir = float3(sin(yaw), 0.0, cos(yaw));
    float3 ro = float3(0.0, altitude + sin(fx_time * bobRate) * bobAmp, zTravel);
    float3 lookAt = float3(ro.x, tan(clamp(pitch, -1.4, 1.4)) * 20.0, ro.z) + dir * 20.0;
    float3 forward = normalize(lookAt - ro);
    float3 right = normalize(cross(forward, float3(0.0, 1.0, 0.0)));
    float3 up = normalize(cross(right, forward));
    float3 localRd = normalize(float3(pUv, 1.5));
    float3 rd = right * localRd.x + up * localRd.y + forward * localRd.z;
    float3 lightPos = float3(ro.x, 10.0, ro.z) + dir * 10.5;
    // sunElevation > 0: a sun fixed in the sky, so shading stays put on the ground as you fly. Otherwise
    // the light travels with the camera, just above the terrain, and the light on each hill shifts as you pass.
    bool sun = sunElevation > 0.0;
    float3 sunDir = normalize(float3(sin(sunAzimuth) * cos(sunElevation), sin(sunElevation), cos(sunAzimuth) * cos(sunElevation)));
    float3 skyColor = lerp(skyHorizon.rgb, skyTop.rgb, clamp(rd.y * 2.5, 0.0, 1.0));
    if (skyPalette > 0.0) {
        float skyT = fx_scene_height(pUv * 0.5 + float2(0.0, fx_time * skySpeed));
        float3 skyPal = palA.rgb + palB.rgb * cos(6.2831853 * (palC.rgb * skyT + palD.rgb));
        skyColor = lerp(skyColor, skyPal, clamp(skyPalette, 0.0, 1.0));
    }
    // March only as far as anything can be seen: to the water plane, or to where fog is opaque (99.75%).
    float tWater = rd.y < -0.0001 ? (waterLevel - ro.y) / rd.y : -1.0;
    float marchEnd = maxDist;
    if (tWater > 0.0) marchEnd = min(marchEnd, tWater);
    if (fog > 0.0) marchEnd = min(marchEnd, pow(6.0 / fog, 1.0 / 3.0));
    float dist = 0.2;
    float prevDist = 0.2;
    float prevD = 1.0;
    float hitD = 0.0;
    bool hit = false;
    int steps = clamp(int(floor(maxSteps + 0.5)), 1, 256);
    for (int i = 0; i < 256; i++) {
        if (i >= steps) break;
        float3 p = ro + rd * dist;
        float h = 0.2 + fx_scene_height(p.xz * 0.08) * heightScale;
        float d = p.y - h;
        if (d <= 0.015) {
            hit = true;
            hitD = d;
            break;
        }
        prevDist = dist;
        prevD = d;
        dist += max(0.08, d * clamp(stepScale, 0.1, 1.0));
        if (dist > marchEnd) break;
    }
    // Marching stopped at the water: if a step jumped over the shore, the land there is above the water
    // plane, so treat the water point as the hit and refine back to the shore below.
    if (!hit && tWater > 0.0 && tWater <= marchEnd + 0.0001 && dist > tWater) {
        float3 pw = ro + rd * tWater;
        float dw = pw.y - (0.2 + fx_scene_height(pw.xz * 0.08) * heightScale);
        if (dw < 0.0) {
            hit = true;
            dist = tWater;
            hitD = dw;
        }
    }
    // A step can land well below the surface on a steep slope; halve the last step back to the crossing,
    // so the hit point does not jump between steps (which shows as bands that slide as the camera moves).
    if (hit && dist > prevDist) {
        float lo = prevDist;
        float hi = dist;
        float dLo = prevD;
        float dHi = hitD;
        for (int j = 0; j < 5; j++) {
            float mid = 0.5 * (lo + hi);
            float3 pm = ro + rd * mid;
            float dm = pm.y - (0.2 + fx_scene_height(pm.xz * 0.08) * heightScale);
            if (dm > 0.0) { lo = mid; dLo = dm; }
            else { hi = mid; dHi = dm; }
        }
        // Finish with a straight-line fit between the last two samples, so the hit lands on the surface
        // itself rather than on whichever sample a step happened to reach: that is what keeps it still.
        dist = (dLo > 0.0 && dHi < 0.0) ? lo + (hi - lo) * dLo / (dLo - dHi) : hi;
    }
    float3 col = skyColor;
    // The sea: a flat plane at waterLevel, in front of any land the ray reaches.
    bool sea = tWater > 0.0 && tWater < maxDist && (!hit || tWater < dist);
    if (sea) {
        dist = tWater;
        float3 wPos = ro + rd * dist;
        float3 wNorm = float3(0.0, 1.0, 0.0);
        float3 wLight = sun ? sunDir : normalize(lightPos - wPos);
        float wFres = pow(clamp(1.0 - dot(-rd, wNorm), 0.0, 1.0), 3.0);
        float wSpec = pow(clamp(dot(reflect(-wLight, wNorm), -rd), 0.0, 1.0), 40.0);
        col = lerp(waterColor.rgb * (0.4 + 0.6 * clamp(wLight.y, 0.0, 1.0)), skyColor, wFres) + wSpec * lightColor.rgb;
    } else if (hit) {
        float3 pos = ro + rd * dist;
        float3 norm = fx_bridge_height_normal(pos, heightScale, detailAmount, detailScale, dist, dist / (1.5 * res.y));
        float3 lightDir = sun ? sunDir : normalize(lightPos - pos);
        float diff = clamp(dot(lightDir, norm), 0.0, 1.0);
        float spec = clamp(dot(reflect(lightDir, norm), -rd), 0.0, 1.0);
        float fresnel = pow(clamp(1.0 - dot(-rd, norm), 0.0, 1.0), 5.0);
        float3 ground = groundColor.rgb;
        float slope = 1.0 - norm.y;
        float rock = rockSlope > 0.0 ? smoothstep(rockSlope - 0.06, rockSlope + 0.06, slope) : 0.0;
        ground = lerp(ground, rockColor.rgb, rock);
        float snow = smoothstep(snowLine - 0.6, snowLine + 0.6, pos.y) * (1.0 - 0.5 * rock);
        ground = lerp(ground, snowColor.rgb, snow);
        col = ((diff + max(ambient, 0.0)) * ground + pow(spec, 10.0) * fresnel) * lightColor.rgb;
        col += float3(fresnel * rim, fresnel * rim, fresnel * rim);
        if (palGain != 0.0) {
            float palT = fx_scene_height(pos.xz * 0.032) * dist * 0.25;
            col += (palA.rgb + palB.rgb * cos(6.2831853 * (palC.rgb * palT + palD.rgb))) * palGain;
        }
    }
    col = lerp(col, skyColor, 1.0 - exp(-max(fog, 0.0) * dist * dist * dist));
    return float4(clamp(col, float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0)), 1.0);
}
