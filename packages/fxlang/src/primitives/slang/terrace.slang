// Steps a scalar field into `steps` flat levels across 0..1, like terraced fields or a mesa.
// `smoothness` (0..1) rounds the step edges: 0 is sharp cliffs, 1 is nearly the original slope.
float fx_prim_terrace(float v, float2 uv, float steps, float smoothness) {
    float n = max(steps, 1.0);
    float x = v * n;
    float w = clamp(smoothness, 0.0, 1.0) * 0.5;
    float f = frac(x);
    float t = w > 0.0001 ? smoothstep(0.5 - w, 0.5 + w, f) : step(0.5, f);
    return (floor(x) + t) / n;
}
