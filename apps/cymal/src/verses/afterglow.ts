export const AFTERGLOW = `// Afterglow by Claude · CC0 1.0
setcps(110/60/4)

stack(
  s("bassdrum1:0*4")
    .gain(0.9),
  s("~ clap ~ clap")
    .gain(0.5)
    .room(0.2),
  s("hihat:0*8")
    .gain("[0.25 0.12]*4")
    .hpf(6000),
  note("<a1 a1 f1 g1>*8")
    .s("sawtooth")
    .lpf(sine.range(400, 1600).slow(4))
    .gain(0.45)
    .orbit(1),
  note("<[a3,c4,e4] [a3,c4,e4] [f3,a3,c4] [g3,b3,d4]>")
    .s("supersaw")
    .attack(0.3)
    .release(0.5)
    .lpf(2000)
    .room(0.6)
    .gain(0.35)
    .orbit(2),
  note("e5 ~ c5 a4 ~ b4 c5 ~")
    .s("triangle")
    .delay(0.35)
    .room(0.4)
    .gain(0.35)
    .orbit(3)
)

osc(6 + m.bass * 18, 0.08, 0.9)
  .rotate(0.4, 0.04)
  .color(1.0, 0.55, 0.35)
  .scale(1.0 + m.kick * 0.08)
  .out()
`;
