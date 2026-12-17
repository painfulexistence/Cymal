export const MIDNIGHT_ACID = `// Midnight Acid by Claude · CC0 1.0
setcps(132/60/4)

stack(
  s("bd*4")
    .gain(1.0),
  s("~ [rim,sd] ~ [rim,sd]")
    .gain(0.65),
  s("~ hh ~ hh*2")
    .gain(0.32),
  note("e2 e2 g2 e2 b2 e2 d3 b2")
    .s("sawtooth")
    .lpf(sine.range(280, 2600).slow(2))
    .distort(0.35)
    .gain(0.5)
    .orbit(1),
  note("<e4 ~ g4 ~ b4 ~ d5 ~>")
    .s("sine")
    .fm(1.6)
    .fmh(3)
    .fmdecay(0.28)
    .delay(0.4)
    .room(0.35)
    .gain(0.36)
    .orbit(2)
)

osc(30, 0.05, 0.8)
  .modulateRotate(osc(4 + m.bass * 8, 0.1, 0), 0.4 + m.bass * 1.5)
  .blend(osc(60, 0.02, 0.3).kaleid(4), 0.2 + m.melody * 0.5)
  .color(0.55, 1.0, 0.35)
  .out()
`;
