// Move a 2D image by (x, y) in the same units as the 2D SDFs: the frame is 2 units tall, centred
// on 0, x scaled by the aspect ratio, so circleSdf(0.1).shade().translate(0.5, 0) moves the
// circle a quarter of the frame height to the right. +y is up.
float2 fx_prim_translate2(float2 uv, float x, float y) {
    float2 res = max(fx_resolution, float2(1.0, 1.0));
    float aspect = res.x / res.y;
    return uv - float2(x / aspect, -y) * 0.5;
}
