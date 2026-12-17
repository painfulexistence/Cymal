export const INK_BLOOM = `// Ink Bloom by Claude · CC0 1.0
setcps(84/60/4)

stack(
  s("bassdrum1:0 ~ ~ bassdrum1:0? ~ ~ bassdrum1:0 ~")
    .gain(0.85)
    .lpf(2000),
  s("~ ~ tom_rim:2 ~ ~ ~ tom_rim:2 ~")
    .gain(0.45)
    .room(0.3),
  s("[hihat:0 hihat:0?]*4")
    .gain(0.18)
    .hpf(7000)
    .pan(sine.slow(3)),
  n("<0 0 -2 -4>")
    .scale("D2:minor")
    .s("sawtooth")
    .lpf(500)
    .gain(0.5)
    .orbit(1),
  n("<[0 2 4 ~ 6 4 2 ~] [-1 1 3 ~ 5 3 1 ~]>")
    .scale("D4:minor")
    .s("marimba")
    .sometimesBy(0.3, x => x.add(note(12)))
    .room(0.5)
    .delay(0.25)
    .gain(0.5)
    .orbit(2),
  n("<[0,2,4] [0,2,4] [-2,0,2] [-4,-1,1]>")
    .scale("D3:minor")
    .s("supersaw")
    .attack(0.3)
    .release(0.5)
    .lpf(sine.range(600, 2400).slow(8))
    .room(0.7)
    .gain(0.3)
    .orbit(3)
)

fbm(6, 0.5, 2.0, 2.2, 0.03)
  .warp(flow2(1.4, 0.15), 0.2 + m.bass * 0.35)
  .palette([0.08, 0.06, 0.14, 1], [0.12, 0.1, 0.2, 1], [1.0, 1.0, 1.0, 1], [0.6 + m.melody * 0.2, 0.7, 0.8, 1])
  .add(
    fbm(6, 0.5, 2.0, 2.2, 0.03)
      .warp(flow2(1.4, 0.15), 0.2 + m.bass * 0.35)
      .contour(10, 0.05, [0.95, 0.85, 0.7, 1], [0, 0, 0, 1], time * 0.03),
    0.15 + m.melody * 0.25
  )
  .out()
`;
