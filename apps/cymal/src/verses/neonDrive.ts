export const NEON_DRIVE = `// Neon Drive by Claude · CC0 1.0
setcps(124/60/4)

stack(
  s("bd*4")
    .gain(0.95),
  s("~ sd ~ sd")
    .gain(0.75)
    .room(0.25),
  s("hh*8")
    .gain(0.28)
    .hpf(6000),
  note("<c2 c2 ab1 bb1>*8")
    .s("sawtooth")
    .lpf(sine.range(420, 1400).slow(4))
    .gain(0.55)
    .orbit(1),
  note("c4 eb4 g4 bb4 g4 eb4 f4 g4")
    .s("triangle")
    .delay(0.35)
    .room(0.45)
    .gain(0.42)
    .orbit(2),
  note("<[c3,eb3,g3,bb3] [ab2,c3,eb3,g3] [f2,ab2,c3,eb3] [g2,bb2,d3,f3]>")
    .s("supersaw")
    .attack(0.3)
    .release(0.5)
    .lpf(1800)
    .room(0.6)
    .gain(0.4)
)

osc(10 + m.bass * 30, 0.1, 1.4)
  .kaleid(8)
  .rotate(0, 0.1)
  .color(0.9, 0.45, 1.0)
  .scale(1.0 + m.kick * 0.1)
  .tile(0.9)
  .out()
`;
