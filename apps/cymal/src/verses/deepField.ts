export const DEEP_FIELD = `// Deep Field by Claude · CC0 1.0
setcps(70/60/4)

stack(
  s("bassdrum1:0 ~ ~ ~ ~ ~ ~ ~")
    .gain(0.6)
    .lpf(300)
    .room(0.6),
  s("~ ~ ~ ~ ~ ~ triangles:3 ~")
    .gain(0.2)
    .room(0.8)
    .pan(rand),
  note("<[a1@3 e2] [f1@3 c2]>")
    .slow(2)
    .s("sawtooth")
    .lpf(300)
    .attack(1)
    .release(3)
    .gain(0.35)
    .orbit(1),
  note("<[a3,c4,e4,g4] [f3,a3,c4,e4] [d3,f3,a3,c4] [e3,g#3,b3,d4]>")
    .slow(2)
    .s("supersaw")
    .attack(2)
    .release(4)
    .lpf(1800)
    .room(0.9)
    .gain(0.32)
    .orbit(2),
  note("<[e5@3 c5] [a4@2 b4 c5] [d5@3 f5] [e5@4]>")
    .s("vibraphone")
    .off(1/8, x => x.add(note(7)).gain(0.15))
    .room(0.8)
    .delay(0.4)
    .delaytime(0.43)
    .gain(0.3)
    .orbit(3)
)

fbm3(4, 0.5, 2.0, 1.4, 0.02)
  .remap(0.55, 0.95)
  .mask(sphereSdf(1.3), 0.5)
  .colorize([0.02, 0.01, 0.06, 1], [0.55, 0.45, 0.9, 1])
  .volumeMarch({
    steps: 24,
    lightSteps: 2,
    density: 2.5 + m.bass * 2.0,
    cameraDist: 3.6,
    orbit: 0.04,
    ambient: 0.2 + m.melody * 0.4,
    lightDir: [0.4, 0.6, -0.5, 0],
    skyColor: [0.004, 0.003, 0.012, 1]
  })
  .add(
    worley3(3.0, 0.4, 0.01)
      .remap(0.12, 0.02)
      .mask(sphereSdf(1.4), 0.4)
      .colorize([0.6, 0.7, 1.0, 1], [1.0, 0.95, 0.85, 1])
      .volumeMarch({
        steps: 24,
        lightSteps: 0,
        density: 10.0,
        cameraDist: 3.6,
        orbit: 0.04,
        ambient: 1.0,
        skyColor: [0, 0, 0, 1]
      }),
    0.3 + m.melody * 0.4
  )
  .out()
`;
