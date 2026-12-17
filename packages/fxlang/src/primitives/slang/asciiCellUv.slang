// ascii (kernel): where the draw pass reads the pick pass for this pixel: the centre of its cell.
// Cells are `cell` pixels wide and `cell / aspect` tall, counted the way the runtime sizes the pick
// target (two texels per cell width, a rounded number of texels across), so both passes agree on them
// without knowing each other's size. The count need not be whole: the last column or row may be part
// of a cell, and there the lookup stays on the last texel's centre. The runtime maps uv onto the
// target by its unrounded size, hence the last factor: it puts the lookup back on the rounded grid.
float2 fx_prim_asciiCellUv(float2 uv, float cell, float aspect) {
    float2 unrounded = fx_resolution * 2.0 / max(cell, 1.0);
    float2 texels = max(floor(unrounded + 0.5), float2(2.0, 2.0));
    float2 grid = texels * float2(0.5, 0.5 * aspect);
    float2 centre = min((floor(uv * grid) + 0.5) / grid, 1.0 - 0.5 / texels);
    return centre * texels / unrounded;
}
