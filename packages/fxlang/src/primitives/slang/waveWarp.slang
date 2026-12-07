// Dual-frequency animated 2D oscillator wave UV displacement.
float2 fx_prim_waveWarp(float2 uv, float amount, float freqX, float freqY, float speed) {
    float t = fx_time * speed;
    float w1 = sin(uv.y * freqX + t * 2.4) * cos(uv.x * (freqX * 0.733) - t * 1.7);
    float w2 = cos(uv.x * freqY + t * 1.9) * sin(uv.y * (freqY * 0.684) + t * 2.1);
    return uv + float2(w1, w2) * amount;
}
