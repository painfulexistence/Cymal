import type { StarterTrack } from './types';

export const STARTER_TRACKS: StarterTrack[] = [
  {
    id: 'neon-drive',
    title: 'Neon Drive (124 BPM)',
    bpm: 124,
    defaultVisual: 'donut',
    code: `// Pure Strudel live-coding pattern — press Cmd+Enter to hot-swap
setcps(124/60/4)

stack(
  // Four-on-the-floor kick + crisp snare & hats
  s("bd*4").gain(0.95),
  s("~ sd ~ sd").gain(0.75).room(0.25),
  s("hh*8").gain(0.28).hpf(6000),

  // Driving synth bass
  note("<c2 c2 ab1 bb1>*8")
    .s("sawtooth")
    .lpf(sine.range(420, 1400).slow(4))
    .gain(0.55)
    .orbit(1),

  // Shimmering arp lead
  note("c4 eb4 g4 bb4 g4 eb4 f4 g4")
    .s("triangle")
    .delay(0.35)
    .room(0.45)
    .gain(0.42)
    .orbit(2),

  // Lush pad
  note("<[c3,eb3,g3,bb3] [ab2,c3,eb3,g3] [f2,ab2,c3,eb3] [g2,bb2,d3,f3]>")
    .s("pad")
    .lpf(1800)
    .room(0.6)
    .gain(0.4)
)`,
  },
  {
    id: 'midnight-acid',
    title: 'Midnight Acid (132 BPM)',
    bpm: 132,
    defaultVisual: 'time-travel',
    code: `setcps(132/60/4)

stack(
  s("bd*4").gain(1.0),
  s("~ [rim,sd] ~ [rim,sd]").gain(0.65),
  s("~ hh ~ hh*2").gain(0.32),

  // Squelchy 303-style acid line
  note("e2 e2 g2 e2 b2 e2 d3 b2")
    .s("sawtooth")
    .lpf(sine.range(280, 2600).slow(2))
    .distort(0.35)
    .gain(0.5)
    .orbit(1),

  // FM stab accents
  note("<e4 ~ g4 ~ b4 ~ d5 ~>")
    .s("fm")
    .delay(0.4)
    .room(0.35)
    .gain(0.36)
    .orbit(2)
)`,
  },
  {
    id: 'vapor-horizon',
    title: 'Vapor Horizon (88 BPM)',
    bpm: 88,
    defaultVisual: 'summertime',
    code: `setcps(88/60/4)

stack(
  s("bd ~ ~ bd ~ ~ sd ~").gain(0.8).room(0.3),
  s("hh*4").gain(0.2).lpf(5000),

  note("<f2 d2 bb1 c2>")
    .s("bass")
    .lpf(700)
    .gain(0.65),

  note("<[f3,a3,c4,e4] [d3,f3,a3,c4] [bb2,d3,f3,a3] [c3,e3,g3,bb3]>")
    .s("pad")
    .lpf(2200)
    .room(0.75)
    .gain(0.55),

  note("a4 ~ c5 e5 ~ d5 c5 a4")
    .s("piano")
    .delay(0.45)
    .room(0.6)
    .gain(0.38)
    .orbit(2)
)`,
  },
];
