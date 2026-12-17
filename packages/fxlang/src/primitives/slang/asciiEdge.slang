// ascii pass 1 (kernel): edges of the image, one pixel wide, in red; how dark and how bright the pixel
// is in green and blue, for the tone fill (transparent pixels are neither).
// The edge is the Sobel gradient of red, green, blue or alpha, whichever is steepest: colour, so that
// two colours of the same brightness still have an edge between them, and alpha, so that a black
// shape on a transparent stage still has an outline. It is kept only on the pixel where it is largest
// across the edge: compared with the pixels before and after it along the gradient's main axis, and of
// two equal neighbours the second wins. The kept pixel carries the gradient of all three, so a soft or
// antialiased edge counts as much as a hard one (1 = a full step in one channel, black to white for
// instance). Thin edges matter: an edge that runs along a cell boundary must fall in one cell, or both
// cells would draw it.
float2 fx_asciiEdge_sobel(float2 uv, float2 px) {
    float2 dx = float2(px.x, 0.0);
    float2 dy = float2(0.0, px.y);
    float4 tl = fx_sample_input(uv - dx - dy);
    float4 tc = fx_sample_input(uv - dy);
    float4 tr = fx_sample_input(uv + dx - dy);
    float4 ml = fx_sample_input(uv - dx);
    float4 mr = fx_sample_input(uv + dx);
    float4 bl = fx_sample_input(uv - dx + dy);
    float4 bc = fx_sample_input(uv + dy);
    float4 br = fx_sample_input(uv + dx + dy);
    float4 gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
    float4 gy = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr);
    float4 steep = gx * gx + gy * gy;
    float2 g = float2(gx.r, gy.r);
    float best = steep.r;
    if (steep.g > best) { g = float2(gx.g, gy.g); best = steep.g; }
    if (steep.b > best) { g = float2(gx.b, gy.b); best = steep.b; }
    if (steep.a > best) { g = float2(gx.a, gy.a); }
    return g;
}

float4 fx_prim_asciiEdge(float2 uv) {
    float2 px = 1.0 / max(fx_resolution, float2(1.0, 1.0));
    float2 g = fx_asciiEdge_sobel(uv, px);
    float2 across = abs(g.x) >= abs(g.y) ? float2(px.x, 0.0) : float2(0.0, px.y);
    float m = length(g);
    float before = length(fx_asciiEdge_sobel(uv - across, px));
    float after = length(fx_asciiEdge_sobel(uv + across, px));
    // 2% slack: the neighbours are read through a filtered lookup, which can shave a little off them
    float e = (m >= before * 0.98 && m > after * 1.02) ? clamp((m + before + after) / 8.0, 0.0, 1.0) : 0.0;
    float4 c = fx_sample_input(uv);
    float luma = dot(c.rgb, float3(0.2126, 0.7152, 0.0722));
    return float4(e, clamp(c.a - luma, 0.0, 1.0), clamp(luma, 0.0, 1.0), 1.0);
}
