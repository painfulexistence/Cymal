export const TUNNEL = `// Tunnel by Claude · CC0 1.0
setcps(128/60/4)

const kick = s("bassdrum1:0*4")
  .gain(0.95)

const hat = (g) => s("hihat:0*16")
  .gain(g)
  .hpf(8000)

const rim = s("woodblock:0(3,8)")
  .gain(0.3)
  .room(0.2)

const bassline = note("a1 a1 a2 a1 c2 a1 g1 a2")
  .s("sawtooth")
  .lpf(sine.range(300, 1100).slow(8))
  .gain(0.45)

stack(
  kick,
  hat("[0.18 0.08 0.12 0.06]*4"),
  rim.every(4, x => x.fast(2)),
  s("~ slapstick:2")
    .gain(0.5)
    .room(0.25),
  bassline.orbit(1),
  note("<[a3,c4,e4] [a3,c4,e4] [g3,b3,d4] [f3,a3,c4]>(3,8)")
    .s("square")
    .lpf(1400)
    .release(0.1)
    .delay(0.3)
    .delaytime(0.35)
    .gain(0.22)
    .orbit(2)
)

torusSdf(0.9, 0.05, 0.5)
  .union(capsuleSdf(0.3, 0.025, 0.5).rotate(0, 0, 1.5708).translate(0.55, 0, 0).polarRepeat(6))
  .rotate(1.5708, 0, 0)
  .repeat(2.2)
  .scrollZ(2.0 + m.energy * 2.0)
  .rotate(0, 0, time * 0.1)
  .march({
    fog: 0.0004,
    skyColor: [0.01, 0.01, 0.02, 1],
    stepScale: 0.7,
    material0: [0.7, 0.75, 0.85, 1],
    lightPos: [0, 0, 2, 0],
    lightColor: [1.0, 0.85, 0.6, 1],
    ambient: 0.1 + m.kick * 0.3
  })
  .scale(1.0 + m.kick * 0.04)
  .out()
`;
