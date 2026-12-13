export const FOUNDRY = `// Foundry by Claude · CC0 1.0
setcps(112/60/4)

stack(
  s("bassdrum2:0 ~ ~ bassdrum2:0 ~ ~ bassdrum2:0 ~")
    .gain(0.9),
  s("{anvil:0 anvil:2 ~}%8")
    .gain(0.35)
    .room(0.3)
    .pan(0.3),
  s("{brakedrum:0 ~ brakedrum:1 ~ ~}%8")
    .gain(0.3)
    .room(0.3)
    .pan(0.7),
  s("hihat:0*8")
    .gain(0.15)
    .hpf(7000)
    .degradeBy(0.3),
  note("e1")
    .s("sawtooth")
    .struct("x ~ x x ~ x ~ [x x]")
    .lpf(700)
    .distort(0.3)
    .gain(0.4)
    .orbit(1),
  note("<[e3,b3,d4] [e3,a3,c4] [e3,b3,d4] [d3,g3,b3]>")
    .s("supersaw")
    .lpf(1200)
    .gain(0.16)
    .jux(x => x.rev())
    .room(0.6)
    .orbit(2),
  note("<e5 g5 b5 d6>")
    .ply(2)
    .s("vibraphone")
    .gain(0.25)
    .room(0.5)
    .delay(0.25)
    .orbit(3)
)

torusSdf(1.0, 0.32, 0.5)
  .displace(fbm3(4, 0.5, 2.0, 2.0, 0.2), 0.12 + m.bass * 0.25)
  .twist(0.3 + m.kick * 0.4, 'y')
  .smoothSubtract(sphereSdf(0.4, 0.5).translate(0.9, 0.35, 0), 0.15)
  .smoothUnion(sphereSdf(0.45 + m.melody * 0.15, 1.5).translate(0, sin(time) * 0.3, 0), 0.4)
  .union(
    linkSdf(0.14, 0.12, 0.035, 0.5)
      .translate(0, 0.36, 0)
      .union(linkSdf(0.14, 0.12, 0.035, 0.5).rotate(0, 1.5708, 0))
      .union(linkSdf(0.14, 0.12, 0.035, 0.5).translate(0, -0.36, 0))
      .rotate(0, 0, m.kick * 0.15)
      .translate(1.75, 0.3, 0)
  )
  .rotate(0.6, time * 0.2, 0)
  .translate(0, 0, 4.0)
  .march({
    fog: 0.0003,
    skyColor: [0.02, 0.01, 0.008, 1],
    stepScale: 0.5,
    material0: [0.25, 0.22, 0.22, 1],
    material1: [1.0, 0.45, 0.1, 1],
    emissive: [0, 0.6 + m.melody * 0.8, 0, 0],
    lightPos: [2, 3, 0, 0],
    lightColor: [1.0, 0.7, 0.45, 1],
    ambient: 0.1,
    shininess: 30
  })
  .out()
`;
