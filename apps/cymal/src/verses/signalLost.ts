export const SIGNAL_LOST = `// Signal Lost by Claude · CC0 1.0
setcps(92/60/4)

const hiss = (g) => s("white")
  .gain(g)
  .hpf(3000)
  .lpf(9000)

const drums = (g) => stack(
  s("bassdrum1:0 ~ ~ bassdrum1:0 ~ ~ bassdrum1:0 ~")
    .gain(0.85 * g),
  s("~ ~ cajon:3 ~ ~ ~ cajon:3 ~")
    .gain(0.45 * g)
    .room(0.3),
  s("hihat:0*8")
    .gain(0.18 * g)
    .hpf(7000)
)

const bass = note("<c2 c2 ab1 bb1>*4")
  .s("sawtooth")
  .lpf(700)
  .gain(0.4)
  .orbit(1)

const keys = note("<[c4,eb4,g4] [c4,eb4,g4] [ab3,c4,eb4] [bb3,d4,f4]>")
  .s("supersaw")
  .attack(0.3)
  .release(0.5)
  .lpf(2000)
  .room(0.6)
  .gain(0.3)
  .orbit(2)

const tune = note("<[g4 ~ eb5 d5 ~ c5 bb4 c5] [g4 ~ ~ ~ f4 eb4 f4 ~]>")
  .s("triangle")
  .delay(0.3)
  .room(0.5)
  .gain(0.32)
  .orbit(3)

arrange(
  [4, stack(hiss(0.06), note("<c6 ~ ~ f5>").s("sine").gain(0.05).room(0.9))],
  [8, stack(hiss(0.03), keys.lpf(800), tune.hpf(800).gain(0.2))],
  [8, stack(drums(1), bass, keys, tune)],
  [4, stack(hiss(0.04), keys.lpf(600), tune.slow(2).hpf(1200).gain(0.18))],
  [8, stack(drums(1.1), bass, keys, tune, tune.add(note(12)).gain(0.15))],
  [4, stack(hiss(0.07), keys.lpf(400).gain(0.15))]
)

stitch(
  scene(
    particles(300, 0.0015, 0.0, 0.0, 0, 1.0, 0)
      .add(solid(0.05, 0.05, 0.06), 1)
      .scanlines(0.6, 400, 6)
      .filmGrain(0.2, 24),
    4 * m.cycle,
    { fadeIn: 1 }
  ),
  scene(
    osc(20, 0.05, 0)
      .scanlines(0.6 - v.progress * 0.4, 400, 4)
      .gradientMap([0.05, 0.02, 0.0, 1], [0.7, 0.35, 0.05, 1], [1.0, 0.85, 0.5, 1], 1.0)
      .filmGrain(0.15 * (1 - v.progress), 24),
    8 * m.cycle
  ),
  scene(
    fbm(5, 0.5, 2.0, 4.0, 0.0, 3)
      .terrace(6, 0.15)
      .heightMarch({
        speed: 0.9,
        altitude: 4.0,
        fog: 0.0002,
        paletteGain: 0,
        ambient: 0.3,
        groundColor: [0.85, 0.5, 0.3, 1],
        rockSlope: 0.45,
        rockColor: [0.5, 0.22, 0.15, 1],
        skyPalette: 0,
        skyTop: [0.3, 0.5, 0.75, 1],
        skyHorizon: [1.0, 0.85, 0.65, 1],
        lightColor: [1.0, 0.85, 0.7, 1],
        rim: 0.3
      })
      .celShade(4)
      .scale(1.0 + m.kick * 0.02),
    8 * m.cycle,
    { fadeIn: [0.5, [1, 0.9, 0.7]] }
  ),
  scene(
    fbm(5, 0.5, 2.0, 4.0, 0.0, 3)
      .terrace(6, 0.15)
      .heightMarch({
        speed: 0.8,
        altitude: 4.0,
        fog: 0.0002,
        paletteGain: 0,
        ambient: 0.3,
        groundColor: [0.85, 0.5, 0.3, 1],
        rockSlope: 0.45,
        rockColor: [0.5, 0.22, 0.15, 1],
        skyPalette: 0,
        skyTop: [0.3, 0.5, 0.75, 1],
        skyHorizon: [1.0, 0.85, 0.65, 1],
        lightColor: [1.0, 0.85, 0.7, 1],
        rim: 0.3
      })
      .pixelOutline(4 + v.progress * 12)
      .scanlines(0.3, 400, 3),
    4 * m.cycle
  ),
  scene(
    hexPrismSdf(0.9, 0.05, 0.5)
      .subtract(hexPrismSdf(0.82, 0.2, 0.5))
      .rotate(1.5708, 0, 0)
      .repeat(2.2)
      .scrollZ(2.5)
      .march({
        fog: 0.0004,
        skyColor: [0.01, 0.01, 0.02, 1],
        stepScale: 0.7,
        material0: [0.8, 0.8, 0.85, 1],
        lightPos: [0, 0, 2, 0],
        lightColor: [1, 1, 1, 1],
        ambient: 0.1 + m.kick * 0.3
      })
      .gradientMap([0.03, 0.0, 0.05, 1], [0.8, 0.3, 0.2, 1], [1.0, 0.9, 0.6, 1], 1.0)
      .bloom(0.55, 1.0, 0.8 + m.melody * 0.6),
    8 * m.cycle,
    { fadeIn: [0.5, [1, 0.9, 0.7]] }
  ),
  scene(
    particles(300, 0.0015, 0.0, 0.0, 0, 1.0, 0)
      .add(solid(0.05, 0.05, 0.06), 1)
      .scanlines(0.6, 400, 6)
      .filmGrain(0.2, 24),
    5 * m.cycle,
    { fadeOut: 4 }
  )
)
  .out()
`;
