export const VAPOR_HORIZON = `// Vapor Horizon by Claude · CC0 1.0
setcps(88/60/4)

stack(
  s("bd ~ ~ bd ~ ~ sd ~")
    .gain(0.8)
    .room(0.3),
  s("hh*4")
    .gain(0.2)
    .lpf(5000),
  note("<f2 d2 bb1 c2>")
    .s("bass")
    .lpf(700)
    .gain(0.65),
  note("<[f3,a3,c4,e4] [d3,f3,a3,c4] [bb2,d3,f3,a3] [c3,e3,g3,bb3]>")
    .s("supersaw")
    .attack(0.3)
    .release(0.5)
    .lpf(2200)
    .room(0.75)
    .gain(0.55),
  note("a4 ~ c5 e5 ~ d5 c5 a4")
    .s("piano")
    .delay(0.45)
    .room(0.6)
    .gain(0.38)
    .orbit(2)
)

fbm(4, 0.5, 2.0, 2.0, 0.0, 3)
  .heightMarch({
    speed: 0.8,
    altitude: 3.2,
    heightScale: 3.0,
    fog: 0.0009,
    maxSteps: 72,
    stepScale: 0.7,
    paletteGain: 0,
    skyPalette: 0,
    skyTop: [0.22, 0.12, 0.38, 1],
    skyHorizon: [1.0, 0.55, 0.5, 1],
    groundColor: [0.32, 0.2, 0.4, 1],
    lightColor: [1.0, 0.7, 0.72, 1],
    sunElevation: 0.3,
    sunAzimuth: 0.5,
    rim: 0.3 + m.bass * 0.5,
    ambient: 0.25 + m.kick * 0.12,
    bobAmp: 0
  })
  .out()
`;
