export const MONSOON_MARKET = `// Monsoon Market by Claude · CC0 1.0
setcps(240/60/7)

const call = "[d5@2 eb5 f#5@2 eb5 d5] [c5@2 bb4 a4@4]"
const response = "[bb4 c5 bb4 a4@2 g4 f#4] [g4@2 f#4 eb4@2 d4@2]"
const climb = "[d5@2 eb5 f#5@2 g5 a5] [bb5@2 a5 g5@2 f#5 eb5]"
const home = "[f#5 g5 f#5 eb5@2 d5 c5] [d5@7]"
const tune = "<" + [call, response, climb, home].join(" ") + ">"

const third = "<[f#5@2 g5 a5@2 g5 f#5] [eb5@2 d5 c5@4] [d5 eb5 d5 c5@2 bb4 a4] [bb4@2 a4 g4@2 f#4@2] " +
  "[f#5@2 g5 a5@2 bb5 c6] [d6@2 c6 bb5@2 a5 g5] [a5 bb5 a5 g5@2 f#5 eb5] [f#5@7]>"

const ornate = "<[d5 eb5 d5 eb5 f#5@2 d5] [c5 d5 c5 bb4 a4@3] " + response + ">"

const chords = "<[d3,f#3,a3] [c3,eb3,g3] [g2,bb2,d3] [eb3,g3,bb3] [d3,f#3,a3] [g2,bb2,d3] [c3,eb3,g3] [d3,f#3,a3]>"
const roots = "<d2 c2 g1 eb2 d2 g1 c2 d2>"

const crowd = (g) => s("pink")
  .gain(g)
  .lpf(900)
  .hpf(200)
  .pan(sine.slow(5))
  .orbit(5)

const rain = (g) => s("white")
  .gain(g)
  .hpf(3000)
  .lpf(9000)
  .pan(sine.fast(2).range(0.3, 0.7))
  .orbit(5)

const drone = note("[d2,a2]")
  .s("sawtooth")
  .lpf(380)
  .attack(0.6)
  .release(1.5)
  .gain(0.2)
  .room(0.5)
  .orbit(3)

const zither = (pat, g) => note(pat)
  .s("dantranh")
  .gain(g)
  .room(0.45)
  .delay(0.2)
  .delaytime(0.4375)
  .delayfeedback(0.3)
  .orbit(1)

const sax = (pat, g) => note(pat)
  .s("sax")
  .gain(g)
  .room(0.55)
  .size(0.7)
  .orbit(1)

const groove = "[darbuka:0 ~ darbuka:12 ~ darbuka:0 darbuka:12 darbuka:12]"
const fill = "[darbuka:0 darbuka:16 darbuka:12 darbuka:16 [darbuka:12 darbuka:16] [darbuka:12 darbuka:16] [darbuka:12 darbuka:12]]"

const hand = s("<" + Array(7).fill(groove).join(" ") + " " + fill + ">")
  .gain(1.4)
  .room(0.2)
  .orbit(6)

const running = s("[darbuka:0 [darbuka:16 darbuka:16] darbuka:12 [darbuka:16 darbuka:12] darbuka:0 [darbuka:12 darbuka:16] [darbuka:12 darbuka:12]]")
  .gain(1.7)
  .room(0.2)
  .orbit(6)

const boom = s("framedrum:7 ~ ~ ~ ~ ~ ~")
  .gain(0.8)
  .lpf(500)
  .orbit(6)

const bass = note(roots)
  .s("sawtooth")
  .struct("x ~ x ~ x x ~")
  .lpf(sine.range(380, 900).slow(8))
  .lpq(6)
  .decay(0.3)
  .sustain(0.4)
  .gain(0.45)
  .orbit(3)

const comp = note(chords)
  .s("sawtooth")
  .struct("~ ~ x ~ ~ x ~")
  .lpf(1600)
  .decay(0.15)
  .sustain(0)
  .gain(0.08)
  .room(0.4)
  .orbit(2)

const tambo = s("~ ~ ~ ~ ~ ~ tambourine:0")
  .gain(0.22)
  .hpf(4000)
  .pan(0.65)

const dusk = stack(
  crowd(0.02),
  drone,
  note("<[d3,a3] ~ ~ [d3,a3] ~ ~>")
    .s("pipeorgan_quiet")
    .gain(0.08)
    .attack(1)
    .release(2)
    .room(0.7)
    .orbit(2),
  zither("<" + call + " ~ " + call.replace(/5/g, "4") + " ~>", 0.8)
)

const marketA = stack(
  crowd(0.03),
  drone.gain(0.1),
  hand,
  boom,
  bass,
  zither(tune, 0.8),
  comp
)

const marketB = stack(
  crowd(0.035),
  hand,
  boom,
  bass,
  zither(tune, 0.75),
  comp,
  tambo,
  note("<[~ ~ ~ ~ a5 ~ d6] [~ ~ ~ ~ ~ ~ ~] [~ ~ ~ ~ f#5 ~ a5] [~ ~ ~ ~ ~ ~ ~]>")
    .s("glockenspiel")
    .gain(0.2)
    .room(0.5)
    .orbit(4)
)

const sing = stack(
  crowd(0.04),
  hand.gain(0.75),
  boom,
  note(roots)
    .s("sawtooth")
    .struct("x ~ ~ ~ x ~ ~")
    .lpf(700)
    .gain(0.4)
    .orbit(3),
  sax(ornate, 0.16)
    .delay(0.18)
    .delaytime(0.4375)
    .delayfeedback(0.25),
  s("<~ [clap:6 ~ clap:7 ~ clap:6 clap:8 clap:7] ~ [clap:6 ~ clap:7 ~ clap:6 clap:8 clap:7]>")
    .gain(0.45)
    .room(0.35)
    .orbit(6),
  zither(response, 0.3)
    .add(note(-12)),
  note(chords)
    .s("supersaw")
    .attack(0.3)
    .release(0.5)
    .lpf(1400)
    .gain(0.1)
    .room(0.6)
    .orbit(2)
)

const turn = stack(
  s("[darbuka:12 darbuka:16]*7")
    .gain("<[0.3 0.2]*7 [0.6 0.45]*7>")
    .orbit(6),
  s("white")
    .gain(saw.range(0.0, 0.12).slow(2))
    .hpf(saw.range(600, 6000).slow(2))
    .orbit(5),
  s("<~ timpani_roll:0>")
    .gain(0.5)
    .room(0.5)
    .orbit(6),
  sax("<[d5@7] [eb5@7]>", 0.18)
)

const pour = (pat) => pat.add(note(1))

const downpour = stack(
  rain(sine.range(0.05, 0.09).slow(4)),
  s("<oceandrum:0 ~ ~ ~>")
    .gain(0.35)
    .orbit(5),
  s("<gong:0 ~ ~ ~ ~ ~ ~ ~ timpani_roll:0 ~ ~ ~ ~ ~ ~ ~>")
    .gain(0.5)
    .room(0.5)
    .orbit(6),
  running,
  boom.gain(1.0),
  pour(
    note(roots)
      .add(note(-12))
      .s("sawtooth")
      .struct("x x ~ x x x ~")
      .lpf(sine.range(300, 1100).slow(4))
      .lpq(8)
      .gain(0.38)
      .orbit(3)
  ),
  pour(sax(tune, 0.2)),
  pour(zither(tune, 0.6).add(note(12))),
  pour(note(chords).s("supersaw").lpf(2400).gain(0.11).room(0.4).orbit(2)),
  note("[d6|a6|f#6|eb7|bb6]*7")
    .s("glockenspiel")
    .degradeBy(0.55)
    .gain(0.1)
    .room(0.6)
    .orbit(4)
)

const flicker = stack(
  rain(0.08),
  running
    .degradeBy(0.4)
    .lpf(saw.range(6000, 300).slow(2)),
  pour(sax(tune, 0.2))
    .degradeBy(0.5)
    .lpf(saw.range(4000, 200).slow(2)),
  pour(
    note(roots)
      .add(note(-12))
      .s("sawtooth")
      .struct("x x ~ x x x ~")
      .lpf(saw.range(1000, 100).slow(2))
      .gain(0.38)
      .orbit(3)
  )
)

const blackout = stack(
  rain(0.05),
  s("clap:6 ~ clap:8 ~ clap:7 clap:9 clap:8")
    .gain(0.5)
    .room(0.55)
    .size(0.7)
    .orbit(6),
  s("darbuka:0 ~ ~ ~ darbuka:0 ~ ~")
    .gain(0.5)
    .room(0.4)
    .orbit(6),
  note("<" + call + " ~ ~ " + call + " ~ ~>")
    .add(note(-12))
    .s("sawtooth")
    .vowel("<o a o u>")
    .lpf(1200)
    .attack(0.08)
    .release(0.4)
    .gain(0.12)
    .room(0.7)
    .orbit(2),
  note("<~ ~ ~ ~ " + response + " ~ ~>")
    .add(note(-12))
    .s("sawtooth")
    .vowel("a")
    .lpf(1000)
    .attack(0.1)
    .release(0.4)
    .gain(0.1)
    .room(0.8)
    .pan(0.3)
    .orbit(2)
)

const relight = stack(
  note("<[d2,a2,d3] ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~>")
    .s("sawtooth")
    .lpf(saw.range(200, 3000))
    .gain(0.15)
    .orbit(3),
  rain(0.02),
  hand,
  boom,
  bass,
  tambo,
  s("~ ~ clap:6 ~ clap:7 ~ ~")
    .gain(0.32)
    .room(0.35)
    .orbit(6),
  sax(tune, 0.2),
  zither(third, 0.6),
  note(chords)
    .s("supersaw")
    .attack(0.3)
    .release(0.5)
    .lpf(2200)
    .gain(0.16)
    .room(0.6)
    .orbit(2),
  note("<d6 a5 f#6 eb6 d6 a5 f#6 [d6 a6]>")
    .s("belltree")
    .gain(0.3)
    .room(0.7)
    .size(0.8)
    .orbit(4)
)

const steam = stack(
  note("[d6|a6|f#6|bb6]*7")
    .s("glockenspiel")
    .degradeBy(0.8)
    .gain(0.08)
    .room(0.6)
    .orbit(4),
  drone.gain(0.1),
  note("<" + call + " " + home + ">")
    .slow(2)
    .s("dantranh_tremolo")
    .gain(0.25)
    .room(0.7)
    .size(0.8)
    .orbit(1),
  s("<darbuka:0 ~ ~ ~>")
    .gain(0.5)
    .room(0.5)
    .orbit(6),
  crowd(0.012)
)

arrange(
  [6, dusk],
  [8, marketA],
  [8, marketB],
  [10, sing],
  [2, turn],
  [16, downpour],
  [2, flicker],
  [8, blackout],
  [12, relight],
  [8, steam]
)

speed = () => 0.7 + m.energy * 1.0 + m.kick * 0.4

const showers = particles(45, 0.0012, -0.12, -1.8, 10)
  .color(0.7, 0.78, 0.95, 1)

stitch(
  scene(
    fbm3(4, 0.5, 2.0, 1.5, 0.05)
      .scroll(0.03, 0.02, 0.06)
      .remap(0.62 - v.progress * 0.12, 0.95)
      .mask(sphereSdf(1.2), 0.5)
      .colorize([0.08, 0.02, 0.04, 1], [1.0, 0.55, 0.3, 1])
      .volumeMarch({
        steps: 40,
        lightSteps: 4,
        density: 1.5 + v.progress * 2.5,
        cameraDist: 3.8,
        orbit: 0.03,
        ambient: 0.25,
        lightDir: [0.4, 0.7, -0.4, 0],
        skyColor: [0.02, 0.008, 0.012, 1]
      })
      .add(
        circleSdf(0.006 + m.melody * 0.014)
          .shade({ fill: [1.0, 0.8, 0.5, 1], glow: 0.15 + m.melody * 0.6 }),
        min(1.0, v.progress * 2.0)
      )
      .bloom(0.7, 1, 0.9),
    6 * m.cycle,
    { fadeIn: 4 }
  ),
  scene(
    ellipsoidSdf(0.13, 0.18, 0.13, 2.5)
      .repeat(1.8)
      .scrollZ(0.6)
      .rotate(0, 0, v.elapsed * 0.03)
      .waveY(1.2, 0.04 + m.kick * 0.04)
      .march({
        fog: 0.0009,
        skyColor: [0.008, 0.003, 0.004, 1],
        maxDist: 40,
        material2: [1.0, 0.5, 0.22, 1],
        lightPos: [0, 0, 0, 0],
        lightColor: [1.0, 0.8, 0.6, 1],
        ambient: 0.3 + m.melody * 0.5,
        paletteA: [0, 0, 0, 1],
        paletteB: [0.3, 0.1, 0.04, 1],
        paletteC: [1, 1, 1, 1],
        paletteD: [0.0, 0.1, 0.25, 1],
        paletteGain: 0.3,
        acidFreq: 0.3
      })
      .scale(1.0 + m.kick * 0.04)
      .bloom(0.55, 1, 1.0 + m.melody * 0.6),
    16 * m.cycle,
    { fadeIn: [1.5, [1, 0.8, 0.6]] }
  ),
  scene(
    fbm(5, 0.5, 2.0, 2.4, 0.04)
      .warp(flow2(1.6, 0.2), 0.1 + m.bass * 0.2)
      .palette([0.06, 0.02, 0.03, 1], [0.08, 0.04, 0.04, 1], [1, 1, 1, 1], [0.0, 0.1, 0.2, 1])
      .add(
        circleSdf(0.012 + m.melody * 0.02)
          .shade({ fill: [1.0, 0.82, 0.55, 1], glow: 0.15 + m.melody * 0.5 })
          .translate(sin(time * 1.4) * 0.7, sin(time * 2.6) * 0.28 + m.melody * 0.12),
        1.0
      )
      .feedback(0.96, 1.0, 0.0)
      .bloom(0.7, 1, 1.0),
    10 * m.cycle,
    { fadeIn: [1, [1, 0.8, 0.6]] }
  ),
  scene(
    fbm(5, 0.5, 2.0, 2.4, 0.08)
      .warp(flow2(2.4, 0.5), 0.3 + v.progress * 0.4)
      .palette([0.02, 0.03, 0.06, 1], [0.04, 0.05, 0.08, 1], [1, 1, 1, 1], [0.5, 0.6, 0.7, 1])
      .add(
        circleSdf(0.01 + m.melody * 0.02)
          .shade({ fill: [1.0, 0.82, 0.55, 1], glow: 0.3 })
          .translate(sin(time * 0.9) * 0.6, sin(time * 1.7) * 0.25),
        1.0
      )
      .feedback(0.8, 1.0, 0.0)
      .chromaShift(v.progress * 0.006),
    2 * m.cycle
  ),
  scene(
    ellipsoidSdf(0.13, 0.18, 0.13, 2.5)
      .repeat(1.8)
      .scrollZ(1.1)
      .rotate(0, 0, sin(v.elapsed * 0.6) * 0.15)
      .waveY(1.6, 0.1 + m.kick * 0.08)
      .march({
        fog: 0.0016,
        skyColor: [0.01, 0.015, 0.03, 1],
        maxDist: 40,
        material2: [1.0, 0.5, 0.22, 1],
        lightPos: [0, 0, 0, 0],
        lightColor: [0.8, 0.8, 0.9, 1],
        ambient: 0.25 + m.melody * 0.5,
        paletteA: [0, 0, 0, 1],
        paletteB: [0.1, 0.1, 0.2, 1],
        paletteC: [1, 1, 1, 1],
        paletteD: [0.5, 0.6, 0.7, 1],
        paletteGain: 0.25,
        acidFreq: 0.3
      })
      .add(showers, 0.7 + m.snare * 0.5)
      .add(solid(0.75, 0.8, 1.0), m.snare * 0.08)
      .scale(1.0 + m.kick * 0.05)
      .chromaShift(0.001 + m.snare * 0.004)
      .bloom(0.6, 1, 0.9),
    16 * m.cycle,
    { fadeIn: [0.4, [0.8, 0.85, 1.0]] }
  ),
  scene(
    ellipsoidSdf(0.13, 0.18, 0.13, 2.5)
      .repeat(1.8)
      .scrollZ(1.1)
      .march({
        fog: 0.0016,
        skyColor: [0.005, 0.008, 0.015, 1],
        maxDist: 40,
        material2: [1.0, 0.5, 0.22, 1],
        lightPos: [0, 0, 0, 0],
        lightColor: [0.8, 0.8, 0.9, 1],
        ambient: (sin(time * 37) > 0) * (0.6 - v.progress * 0.6),
        paletteGain: 0.0
      })
      .add(showers, 0.5),
    2 * m.cycle
  ),
  scene(
    solid(0.0, 0.0, 0.0)
      .add(showers, 0.15 + m.snare * 0.6)
      .add(
        circleSdf(0.004 + m.melody * 0.006)
          .shade({ fill: [1.0, 0.75, 0.45, 1], glow: m.melody * 0.35 }),
        1.0
      )
      .add(solid(0.7, 0.75, 0.95), m.snare * 0.25)
      .bloom(0.6, 1, 0.8),
    8 * m.cycle
  ),
  scene(
    ellipsoidSdf(0.13, 0.18, 0.13, 2.5)
      .repeat(1.8)
      .scrollZ(0.8)
      .rotate(0, 0, v.elapsed * 0.05)
      .waveY(1.2, 0.05 + m.kick * 0.04)
      .march({
        fog: 0.0009,
        skyColor: [0.01, 0.004, 0.004, 1],
        maxDist: 40,
        material2: [1.0, 0.55, 0.25, 1],
        lightPos: [0, 0, 0, 0],
        lightColor: [1.0, 0.85, 0.65, 1],
        ambient: 0.45 + m.melody * 0.5,
        paletteA: [0, 0, 0, 1],
        paletteB: [0.3, 0.12, 0.04, 1],
        paletteC: [1, 1, 1, 1],
        paletteD: [0.0, 0.1, 0.25, 1],
        paletteGain: 0.35,
        acidFreq: 0.3
      })
      .mask(circleSdf(v.progress * 3.0).shade({ fill: [1, 1, 1, 1], glow: 0.6 }))
      .feedback(0.7, 1.0, 0.0)
      .scale(1.0 + m.kick * 0.05)
      .bloom(0.5, 1, 1.3 + m.melody * 0.5),
    12 * m.cycle
  ),
  scene(
    fbm3(4, 0.5, 2.0, 1.6, 0.05)
      .scroll(0, 0.08, 0.03)
      .remap(0.5 + v.progress * 0.3, 0.95)
      .mask(sphereSdf(1.15), 0.5)
      .colorize([0.16, 0.06, 0.03, 1], [1.0, 0.75, 0.5, 1])
      .volumeMarch({
        steps: 36,
        lightSteps: 3,
        density: 4.0 - v.progress * 3.0,
        cameraDist: 3.3,
        orbit: 0.04,
        ambient: 0.3,
        lightDir: [-0.3, 0.7, -0.5, 0],
        skyColor: [0.02, 0.006, 0.004, 1]
      })
      .add(
        circleSdf(0.008 + m.melody * 0.016)
          .shade({ fill: [1.0, 0.82, 0.55, 1], glow: 0.15 + m.melody * 0.6 }),
        1.0 - v.progress * 0.5
      )
      .bloom(0.65, 1, 1.0),
    9 * m.cycle,
    { fadeIn: [2, [1, 0.8, 0.6]], fadeOut: 5 }
  )
)
  .filmGrain(0.04, 24)
  .out()
`;
