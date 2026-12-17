export const AFTERIMAGE = `// Afterimage by Claude · CC0 1.0
setcps(122/60/4)

stack(
  s("bassdrum1:0*4")
    .gain(0.95),
  s("~ sd ~ sd")
    .gain(0.5)
    .room(0.3),
  s("[~ hihat:0]*4")
    .gain(0.3)
    .hpf(6000),
  s("cabasa:0*16")
    .gain("[0.12 0.06]*8")
    .swingBy(1/6, 4),
  chord("<Am7 Dm7 G7 Cmaj7>")
    .voicing()
    .struct("~ x ~ x ~ x ~ x")
    .s("supersaw")
    .attack(0.05)
    .release(0.25)
    .lpf(sine.range(900, 3000).slow(8))
    .room(0.5)
    .gain(0.3)
    .orbit(1),
  note("<a1 d2 g1 c2>")
    .struct("x ~ ~ x ~ x ~ ~")
    .s("sawtooth")
    .lpf(600)
    .gain(0.45)
    .orbit(2),
  n("0 1 2 3 4 3 2 1")
    .chord("<Am7 Dm7 G7 Cmaj7>")
    .voicing()
    .s("triangle")
    .mask("<1 1 1 0>")
    .delay(0.3)
    .delaytime(0.37)
    .room(0.4)
    .gain(0.28)
    .orbit(3)
)

circleSdf(0.18 + m.kick * 0.1)
  .onion(0.006)
  .union(circleSdf(0.035).translate(0.42, 0).rotate(0, 1.2))
  .union(arcSdf(0.3, 0.1 + m.melody * 0.3, 0.008, 0).rotate(0, -0.7))
  .shade({ fill: [0.2, 0.9, 1.0, 1] })
  .add(
    starSdf(5, 0.08 + m.melody * 0.08, 0.03)
      .shade({ fill: [1.0, 0.3, 0.7, 1] })
      .rotate(0, 0.4),
    1.0
  )
  .feedback(0.88, 1.025, 0.02)
  .bloom(0.5, 1.0, 1.0)
  .chromaShift(0.002 + m.snare * 0.01)
  .out()
`;
