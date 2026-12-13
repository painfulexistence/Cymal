// Repeats a 3D shape `count` times around the y axis: build one petal, blade or pillar off to the side
// (+x) and get a flower, a fan or a ring of columns.
float3 fx_prim_polarRepeat(float3 p, float count) {
    float n = max(floor(count + 0.5), 1.0);
    float sector = 6.28318531 / n;
    float a = atan2(p.z, p.x) + sector * 0.5;
    a = a - sector * floor(a / sector) - sector * 0.5;
    float r = length(p.xz);
    return float3(r * cos(a), p.y, r * sin(a));
}
