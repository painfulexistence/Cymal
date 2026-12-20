export const GLACIER = `// Glacier by Claude · CC0 1.0
setcps(72/60/4)

const hook = "[f#5@2 c#6@2] [b5@4] [a5@2 g#5@2] [f#5@4]"

const theme = "<" + hook + " [f#5@2 c#6@2] [e6@3 d6] [c#6@2 b5@2] [c#6@4]>"

const free = "<[e5@2 a5@2] [g#5@4] [f#5@2 e5@2] [c#5@4] [e5@2 a5@2] [c#6@3 b5] [a5@2 g#5@2] [a5@4]>"

const ice = "<[f#3,a3,c#4] [d3,f#3,a3] [a2,c#3,e3] [e3,g#3,b3] [f#3,a3,c#4] [d3,f#3,a3] [b2,d3,f#3] [c#3,e#3,g#3]>"
const iceLo = "<f#1 d2 a1 e2 f#1 d2 b1 c#2>"

const sun = "<[a2,e3,c#4] [e3,b3,g#4] [f#3,c#4,a4] [d3,a3,f#4] [a2,e3,c#4] [e3,b3,g#4] [d3,a3,f#4] [a2,e3,c#4]>"
const sunLo = "<a1 e2 f#1 d2 a1 e2 d2 a1>"

const wind = (g) => s("pink")
  .gain(g)
  .lpf(sine.range(400, 1400).slow(16))
  .hpf(150)
  .pan(sine.slow(7))
  .orbit(5)

const glass = (pat, g) => note(pat)
  .s("wineglass")
  .gain(g)
  .room(0.85)
  .size(0.9)
  .delay(0.25)
  .delaytime(0.625)
  .delayfeedback(0.35)
  .orbit(4)

const pad = (chords, g) => note(chords)
  .s("supersaw")
  .lpf(1800)
  .attack(1.5)
  .release(3)
  .gain(g)
  .room(0.8)
  .size(0.9)
  .orbit(2)

const years = (chords, g) => note(chords)
  .arp("0 1 2 1 0 2 1 2")
  .fast(2)
  .s("harp")
  .gain(g)
  .room(0.6)
  .orbit(1)

const bass = (roots, g) => note(roots)
  .s("sine")
  .attack(0.4)
  .release(2)
  .gain(g)
  .orbit(3)

const creaks = s("woodblock:0*16")
  .degradeBy(0.85)
  .gain(0.3)
  .speed(rand.range(0.4, 0.9))
  .pan(rand)
  .room(0.6)
  .orbit(6)

const snowfall = stack(
  wind(0.06),
  note("[f#1,c#2]")
    .s("sine")
    .gain(0.18)
    .attack(2)
    .release(3)
    .orbit(3),
  glass("<" + hook.split("] [").slice(0, 2).join("] [") + "] ~ ~ " + "[f#5@2 c#6@2] [b5@4]>", 0.4),
  note("[f#6|c#7|a6|e7]*4")
    .s("glockenspiel")
    .degradeBy(0.75)
    .gain(0.08)
    .pan(rand)
    .room(0.8)
    .orbit(4)
)

const creep = stack(
  wind(0.035),
  pad(ice, 0.12),
  years(ice, 0.22),
  bass(iceLo, 0.3),
  s("bassdrum1:0 ~ ~ ~")
    .gain(0.55)
    .lpf(300)
    .room(0.4)
    .orbit(6),
  s("~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ hihat:0 ~")
    .gain(0.12)
    .hpf(6000)
    .orbit(6),
  note("<~ ~ ~ ~ " + theme.slice(1, -1) + ">")
    .s("pipeorgan_quiet")
    .gain(0.14)
    .room(0.8)
    .orbit(1)
)

const cracks = stack(
  wind(0.03),
  pad(ice, 0.12)
    .lpf(sine.range(800, 3000).slow(6)),
  glass(theme, 0.5),
  creaks,
  years(ice, 0.14),
  bass(iceLo, 0.34),
  s("timpani:0 ~ timpani:0 ~")
    .gain("<0.2 0.25 0.3 0.35 0.4 0.45>")
    .room(0.5)
    .orbit(6),
  s("bassdrum1:0 ~ ~ ~")
    .gain(0.5)
    .lpf(300)
    .orbit(6)
)

const strain = stack(
  note("[c#3,e#3,g#3,c#4]")
    .s("supersaw")
    .attack(0.3)
    .release(0.5)
    .lpf(saw.range(600, 4000).slow(2))
    .gain(0.2)
    .room(0.7)
    .orbit(2),
  s("timpani_roll:0")
    .gain(saw.range(0.15, 0.5).slow(2))
    .room(0.5)
    .orbit(6),
  s("white")
    .gain(saw.range(0, 0.1).slow(2))
    .hpf(saw.range(400, 7000).slow(2))
    .orbit(5),
  s("<~ [~ ~ ~ woodblock:0*8]>")
    .speed(0.5)
    .gain(0.4)
    .orbit(6),
  bass("<c#2 [c#2@3 ~]>", 0.36)
)

const calving = stack(
  s("<[gong:0,bassdrum2:0] ~ ~ ~ gong:0 ~ ~ ~>")
    .gain(0.9)
    .room(0.7)
    .orbit(6),
  s("bassdrum1:1 ~ ~ ~ ~ ~ bassdrum1:1 ~ ~ ~ bassdrum1:1 ~ ~ ~ ~ ~")
    .gain(1.0)
    .lpf(400)
    .room(0.3)
    .orbit(6),
  s("~ ~ ~ ~ timpani:0 ~ ~ ~ ~ ~ ~ ~ timpani:0 ~ tom_mallet:0 tom_mallet:0")
    .gain(0.7)
    .room(0.4)
    .orbit(6),
  s("hihat:0*8")
    .gain("[0.15 0.08]*4")
    .hpf(7000)
    .orbit(6),
  note(ice)
    .s("supersaw")
    .lpf(sine.range(1200, 3600).slow(4))
    .attack(0.05)
    .release(1.2)
    .gain(0.38)
    .room(0.6)
    .orbit(2),
  note(iceLo)
    .add(note(-12))
    .s("sawtooth")
    .lpf(320)
    .gain(0.4)
    .orbit(3),
  note(theme)
    .add(note(-12))
    .s("supersaw")
    .lpf(4000)
    .gain(0.28)
    .room(0.7)
    .orbit(1),
  note(theme)
    .s("tubularbells")
    .gain(0.65)
    .room(0.8)
    .orbit(4),
  s("white")
    .gain(0.04)
    .hpf(2000)
    .lpf(6000)
    .orbit(5)
)

const settle = stack(
  note("<[c#2,g#2] ~>")
    .s("sawtooth")
    .lpf(saw.range(600, 120).slow(2))
    .release(3)
    .gain(0.3)
    .orbit(3),
  s("<timpani_roll:0 ~>")
    .gain(0.4)
    .room(0.7)
    .orbit(6),
  pad("[c#3,e#3,g#3]", 0.14),
  glass("<[c#6@4] [b5@2 a5@2]>", 0.35)
)

const midnight = stack(
  wind(0.015),
  pad(sun, 0.15),
  years(sun, 0.16),
  bass(sunLo, 0.3),
  note(free)
    .s("vibraphone")
    .gain(0.32)
    .room(0.7)
    .delay(0.2)
    .delaytime(0.625)
    .delayfeedback(0.3)
    .orbit(1),
  glass("<~ ~ ~ ~ [e6@2 a6@2] [g#6@4] [f#6@2 e6@2] [c#6@4]>", 0.22),
  s("bassdrum1:0 ~ ~ ~ ~ ~ bassdrum1:0 ~")
    .gain(0.35)
    .lpf(300)
    .orbit(6),
  s("~ ~ ~ ~ framedrum:7 ~ ~ ~")
    .gain(0.25)
    .orbit(6),
  s("~ hihat:0 ~ hihat:0")
    .gain(0.12)
    .hpf(5000)
    .pan(0.6)
    .orbit(6)
)

const melt = stack(
  pad(sun, 0.12),
  note("[a5|c#6|e6|b5]*8")
    .s("marimba")
    .degradeBy(sine.range(0.6, 0.92).slow(12))
    .gain(0.18)
    .room(0.7)
    .pan(rand)
    .orbit(4),
  glass("<[e5@2 a5@2] [g#5@4] [f#5@2 e5@2] [e5@4] ~ ~>", 0.4),
  bass(sunLo, 0.2)
)

arrange(
  [6, snowfall],
  [12, creep],
  [6, cracks],
  [2, strain],
  [6, calving],
  [2, settle],
  [12, midnight],
  [6, melt]
)

speed = () => 0.6 + m.energy * 0.9 + m.kick * 0.4

const snow = particles(14, 0.003, 0.02, -0.08, 0, 0.2)

const drops = particles(10, 0.002, 0.0, -0.5, 4, 0.0, 5)
  .color(1.0, 0.85, 0.7, 1)

stitch(
  scene(
    fbm3(4, 0.5, 2.0, 1.4, 0.03)
      .scroll(0.02, -0.03, 0.04)
      .remap(0.66 - v.progress * 0.1, 0.95)
      .mask(sphereSdf(1.2), 0.5)
      .colorize([0.01, 0.02, 0.05, 1], [0.55, 0.7, 0.95, 1])
      .volumeMarch({
        steps: 24,
        lightSteps: 2,
        density: 1.5 + v.progress * 2.0,
        cameraDist: 3.9,
        orbit: 0.03,
        ambient: 0.2,
        lightDir: [-0.3, 0.8, -0.4, 0],
        skyColor: [0.004, 0.006, 0.016, 1]
      })
      .add(snow, 0.8)
      .add(
        circleSdf(0.004 + m.melody * 0.01)
          .shade({ fill: [0.75, 0.9, 1.0, 1], glow: m.melody * 0.5 })
          .translate(0.2, 0.05),
        1.0
      )
      .bloom(0.7, 1, 0.8),
    6 * m.cycle,
    { fadeIn: 4 }
  ),
  scene(
    worley3(2.6, 0.5, 0.02)
      .remap(0.36 - v.progress * 0.12, 0.08)
      .mask(sphereSdf(1.3), 0.4)
      .colorize([0.04, 0.1, 0.2, 1], [0.7, 0.88, 1.0, 1])
      .volumeMarch({
        steps: 24,
        lightSteps: 2,
        density: 2.0 + v.progress * 5.0,
        cameraDist: 3.6 - v.progress * 0.5,
        orbit: 0.05,
        ambient: 0.15,
        lightDir: [cos(time * 1.885), 0.5 + sin(time * 1.885) * 0.4, -0.4, 0],
        skyColor: [0.01, 0.014, 0.03, 1]
      })
      .gradientMap([0.005, 0.01, 0.03, 1], [0.2, 0.32, 0.5, 1], [0.85, 0.95, 1.0, 1], 0.6)
      .bloom(0.75, 1, 0.7),
    12 * m.cycle
  ),
  scene(
    worley3(2.6, 0.5, 0.02)
      .remap(0.24, 0.08)
      .mask(sphereSdf(1.3), 0.4)
      .colorize([0.02, 0.08, 0.18, 1], [0.6, 0.9, 1.0, 1])
      .volumeMarch({
        steps: 24,
        lightSteps: 2,
        density: 7.0,
        cameraDist: 3.1,
        orbit: 0.05,
        ambient: 0.15 + m.melody * 0.9,
        lightDir: [-0.4, 0.6, -0.5, 0],
        skyColor: [0.008, 0.012, 0.026, 1]
      })
      .chromaShift(m.snare * 0.006)
      .scale(1.0 + m.snare * 0.02)
      .bloom(0.65, 1, 0.8 + m.melody * 0.8),
    6 * m.cycle
  ),
  scene(
    worley3(2.6, 0.5, 0.06)
      .remap(0.24, 0.08)
      .mask(sphereSdf(1.3), 0.4)
      .colorize([0.02, 0.05, 0.12, 1], [0.5, 0.7, 0.9, 1])
      .volumeMarch({
        steps: 24,
        lightSteps: 2,
        density: 7.0 + v.progress * 4.0,
        cameraDist: 3.1 - v.progress * 0.5,
        orbit: 0.05,
        ambient: 0.1,
        lightDir: [-0.4, 0.6, -0.5, 0],
        skyColor: [0.004, 0.006, 0.014, 1]
      })
      .translate(sin(time * 41) * v.progress * 0.012, 0)
      .chromaShift(v.progress * 0.008)
      .bloom(0.65, 1, 0.9),
    2 * m.cycle
  ),
  scene(
    sphereSdf(1.0, 1.5)
      .texture(worley3(2.0, 0.8, 0.0).warp(curl3(1.2, 0.0), 0.3).remap(0.55, 0.7), 1.0)
      .displace(fbm3(3, 0.5, 2.0, 1.8, 0.3), 0.3 + v.progress * 0.5 + m.kick * 0.25)
      .warp(curl3(1.2, 0.3), 0.1 + v.progress * 0.5)
      .translate(0, 0, 5.0)
      .march({
        fog: 0.0005,
        skyColor: [0.01, 0.015, 0.03, 1],
        stepScale: 0.5,
        material1: [0.45, 0.7, 0.9, 1],
        lightPos: [2, 2.5, 1, 0],
        lightColor: [0.8, 0.9, 1.0, 1],
        ambient: 0.15,
        translucency: [0, 0.5 + m.melody * 1.0, 0, 0],
        texture: [0, 0.8, 0, 0],
        shininess: 40
      })
      .add(solid(0.85, 0.95, 1.0), m.kick * 0.15)
      .chromaShift(0.001 + m.kick * 0.008)
      .scale(1.0 + m.kick * 0.06)
      .bloom(0.6, 1, 1.1),
    6 * m.cycle,
    { fadeIn: [0.4, [0.85, 0.95, 1.0]] }
  ),
  scene(
    fbm(5, 0.5, 2.0, 2.0, 0.02)
      .warp(flow2(1.2, 0.1), 0.15 - v.progress * 0.1)
      .palette([0.03 + v.progress * 0.2, 0.05 + v.progress * 0.08, 0.1, 1], [0.05, 0.08, 0.12, 1], [1, 1, 1, 1], [0.5, 0.6, 0.7, 1])
      .feedback(0.8, 1.0, 0.0)
      .bloom(0.7, 1, 0.6),
    2 * m.cycle,
    { fadeOut: [1.5, [1.0, 0.85, 0.7]] }
  ),
  scene(
    octahedronSdf(1.0, 1.5)
      .smoothUnion(octahedronSdf(0.6, 1.5).rotate(0.5, 0.3, 0.2).translate(0.55, 0.35, 0.2), 0.15)
      .texture(worley3(2.4, 0.8, 0.0).warp(curl3(1.2, 0.0), 0.3).remap(0.55, 0.7), 1.0)
      .displace(fbm3(5, 0.5, 2.0, 7.0, 0.0), 0.02)
      .rotate(0.2, time * 0.08, 0.1)
      .translate(0, 0, 5.0)
      .march({
        fog: 0.0001,
        stepScale: 0.6,
        sky: solid(0.4, 0.2, 0.22)
          .add(
            circleSdf(0.05)
              .shade({ fill: [1.0, 0.85, 0.6, 1], glow: 0.5 + m.melody * 0.4 })
              .translate(0.05, 0.06),
            1.0
          ),
        lightPos: [0, 0.5, 80, 0],
        lightColor: [1.0, 0.75, 0.55, 1],
        material1: [0.55, 0.78, 0.9, 1],
        ambient: 0.15,
        translucency: [0, 0.9 + m.melody * 0.8, 0, 0],
        texture: [0, 0.9, 0, 0],
        shininess: 60
      })
      .chromaShift(0.0015)
      .bloom(0.6, 1, 0.9),
    12 * m.cycle,
    { fadeIn: [2, [1.0, 0.85, 0.7]] }
  ),
  scene(
    octahedronSdf(1.0 - v.progress * 0.85, 1.5)
      .smoothUnion(
        octahedronSdf(0.6 - v.progress * 0.55, 1.5)
          .rotate(0.5, 0.3, 0.2)
          .translate(0.55, 0.35, 0.2),
        0.15
      )
      .texture(worley3(2.4, 0.8, 0.0).warp(curl3(1.2, 0.0), 0.3).remap(0.55, 0.7), 1.0)
      .displace(fbm3(5, 0.5, 2.0, 7.0, 0.0), 0.02)
      .rotate(0.2, time * 0.08, 0.1)
      .translate(0, -v.progress * 0.4, 5.0)
      .march({
        fog: 0.0001,
        stepScale: 0.6,
        sky: solid(0.38, 0.19, 0.2)
          .add(
            circleSdf(0.05)
              .shade({ fill: [1.0, 0.82, 0.55, 1], glow: 0.5 })
              .translate(0.05, 0.06),
            1.0
          ),
        lightPos: [0, 0.5, 80, 0],
        lightColor: [1.0, 0.72, 0.5, 1],
        material1: [0.55, 0.78, 0.9, 1],
        ambient: 0.15,
        translucency: [0, 1.2, 0, 0],
        texture: [0, 0.9 - v.progress * 0.6, 0, 0],
        shininess: 60
      })
      .add(drops, 0.6 * (1.0 - v.progress))
      .bloom(0.6, 1, 0.9),
    7 * m.cycle,
    { fadeOut: [5, [1.0, 0.92, 0.85]] }
  )
)
  .filmGrain(0.04, 24)
  .out()
`;
