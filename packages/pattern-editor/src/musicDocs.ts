import { EN_TEMPLATES, fill, type DocsTemplates } from './i18n/templates';

/**
 * Short explanations of the Strudel code Cymal writes, for the editor's tooltips and completion.
 *
 * Written from what each function does.
 * Each entry: a signature line, one or two plain sentences, and optionally a short example.
 * Start from what the tutorial options and starter tracks use; add entries as the code grows.
 */

export interface DocEntry {
  /** How it reads in code, e.g. `.lpf(hz)`. */
  sig: string;
  /** What it does, in plain words. */
  text: string;
  /** A short example, optional. */
  example?: string;
}

/** Functions called on their own: `s(...)`, `note(...)`, `stack(...)`, and the signals. */
const MUSIC_FUNCTIONS_TABLE = {
  s: {
    sig: 's("sounds")',
    text: 'Plays sounds by name, one per step of the pattern: samples (bd, sd, hh…) or synth waveforms (sawtooth, sine…).',
    example: 's("bd sd bd sd")',
  },
  sound: {
    sig: 'sound("sounds")',
    text: 'Same as s(): plays sounds by name, one per step of the pattern.',
  },
  note: {
    sig: 'note("notes")',
    text: 'Plays pitches. Notes are names with an octave (c3, eb4, f#2) or MIDI numbers (60 = middle C). Pick the instrument with .s().',
    example: 'note("c3 eb3 g3").s("piano")',
  },
  n: {
    sig: 'n("numbers")',
    text: 'Picks by number: a sample variant of the sound (bd:0, bd:1…), or a scale degree when .scale() is used.',
  },
  stack: {
    sig: 'stack(a, b, …)',
    text: 'Plays several patterns at the same time, as layers: drums, bass and chords together.',
    example: 'stack(s("bd*4"), note("c2").s("sawtooth"))',
  },
  cat: {
    sig: 'cat(a, b, …)',
    text: 'Plays patterns one after another, one per cycle.',
  },
  fastcat: {
    sig: 'fastcat(a, b, …)',
    text: 'Squeezes the patterns into one cycle, one after another.',
  },
  slowcat: {
    sig: 'slowcat(a, b, …)',
    text: 'Plays patterns one after another, one per cycle (same as cat).',
  },
  arrange: {
    sig: 'arrange([cycles, pattern], …)',
    text: 'Lays out a song: each pattern plays for its number of cycles, then the next one.',
    example: 'arrange([8, verse], [8, chorus])',
  },
  chord: {
    sig: 'chord("symbols")',
    text: 'A pattern of chord symbols (C, Am7, F^7…). Add .voicing() to turn each chord into notes that play.',
    example: 'chord("<C Am F G>").voicing()',
  },
  pure: {
    sig: 'pure(value)',
    text: 'A pattern that repeats one value every cycle.',
  },
  setcps: {
    sig: 'setcps(cycles per second)',
    text: 'Sets the tempo as cycles per second. Write it as setcps(bpm / 60 / beats), with beats the number of beats in a cycle: setcps(120 / 60 / 4) is 120 BPM with 4 beats a cycle. Written another way, a cycle counts as 4 beats.',
    example: 'setcps(120 / 60 / 4)  // 120 BPM',
  },
  setcpm: {
    sig: 'setcpm(cycles per minute)',
    text: 'Sets the tempo as cycles per minute. In 4/4, cycles per minute = BPM / 4.',
  },
  silence: {
    sig: 'silence',
    text: 'A pattern that plays nothing. Handy to mute a layer.',
  },
  sine: {
    sig: 'sine',
    text: 'A smooth wave that rises and falls once per cycle, from 0 to 1. Use it to move a value over time.',
    example: '.lpf(sine.range(400, 2000).slow(4))',
  },
  cosine: {
    sig: 'cosine',
    text: 'Like sine, a quarter of a cycle later.',
  },
  saw: {
    sig: 'saw',
    text: 'A ramp that rises from 0 to 1 over each cycle, then jumps back.',
  },
  isaw: {
    sig: 'isaw',
    text: 'A ramp that falls from 1 to 0 over each cycle.',
  },
  tri: {
    sig: 'tri',
    text: 'A wave that rises and falls in straight lines, 0 to 1 and back, once per cycle.',
  },
  perlin: {
    sig: 'perlin',
    text: 'Smooth random wandering between 0 and 1. Good for small, natural-sounding drift.',
    example: '.gain(perlin.range(0.6, 0.9))',
  },
  rand: {
    sig: 'rand',
    text: 'A new random value between 0 and 1 for every event.',
  },
} satisfies Record<string, DocEntry>;
/** The names MUSIC_FUNCTIONS documents. */
export type MusicFunctionName = keyof typeof MUSIC_FUNCTIONS_TABLE;
export const MUSIC_FUNCTIONS: Record<string, DocEntry> = MUSIC_FUNCTIONS_TABLE;

/** Methods chained with a dot: `.lpf(...)`, `.room(...)`. */
const MUSIC_METHODS_TABLE = {
  s: {
    sig: '.s("sound")',
    text: 'Chooses the instrument for these notes: a synth waveform (sawtooth, triangle, sine) or a sampled one (piano…).',
    example: 'note("c3 e3").s("triangle")',
  },
  sound: { sig: '.sound("sound")', text: 'Same as .s(): chooses the instrument for these notes.' },
  n: { sig: '.n("numbers")', text: 'Picks a sample variant by number (0 is the first), or a scale degree with .scale().' },
  note: { sig: '.note("notes")', text: 'Sets the pitch of each event, by note name (c3, f#4) or MIDI number.' },
  bank: {
    sig: '.bank("name")',
    text: 'Uses the drum sounds of a particular drum machine, e.g. RolandTR808 or RolandTR909, for bd, sd, hh…',
    example: 's("bd sd").bank("RolandTR909")',
  },
  voicing: {
    sig: '.voicing()',
    text: 'Turns chord symbols into notes, spread out the way a keyboard player would voice them.',
    example: 'chord("<C Am F G>").voicing().s("piano")',
  },
  scale: {
    sig: '.scale("root:mode")',
    text: 'Turns numbers into notes of a scale, so n("0 2 4") plays the first, third and fifth notes of it.',
    example: 'n("0 2 4").scale("C:minor")',
  },
  gain: {
    sig: '.gain(amount)',
    text: 'Volume. 1 is full level, 0.5 is quieter, 0 is silent. A pattern of values gives each step its own level.',
    example: 's("hh*8").gain("0.3 0.15")',
  },
  velocity: { sig: '.velocity(0..1)', text: 'How hard each note is played, 0 to 1. Scales the volume.' },
  pan: { sig: '.pan(0..1)', text: 'Left–right position: 0 is left, 0.5 centre, 1 right.' },
  lpf: {
    sig: '.lpf(hz)',
    text: 'Low-pass filter: lets the lows through and cuts the frequencies above this one. Lower values sound darker and more muffled.',
    example: '.lpf(800)',
  },
  cutoff: { sig: '.cutoff(hz)', text: 'Same as .lpf(): low-pass filter frequency in Hz.' },
  lpq: {
    sig: '.lpq(amount)',
    text: 'Resonance of the low-pass filter: boosts the sound right at the cutoff. Higher values ring and whistle.',
    example: '.lpf(600).lpq(8)',
  },
  resonance: { sig: '.resonance(amount)', text: 'Same as .lpq(): resonance of the low-pass filter.' },
  hpf: {
    sig: '.hpf(hz)',
    text: 'High-pass filter: cuts the frequencies below this one. Thins a sound out, e.g. to keep a pad out of the bass.',
    example: '.hpf(300)',
  },
  bpf: { sig: '.bpf(hz)', text: 'Band-pass filter: keeps a band around this frequency and cuts above and below it.' },
  lpenv: {
    sig: '.lpenv(amount)',
    text: 'Filter envelope depth: how far the low-pass filter opens at the start of each note before settling. Gives a "wow" or a pluck.',
  },
  lpdecay: { sig: '.lpdecay(seconds)', text: 'How long the filter envelope takes to fall back after each note starts.' },
  lpattack: { sig: '.lpattack(seconds)', text: 'How long the filter envelope takes to open at the start of each note.' },
  room: {
    sig: '.room(amount)',
    text: 'Reverb: puts the sound in a space. 0 is dry; around 0.3 is a small room, near 1 a large hall.',
    example: '.room(0.5)',
  },
  size: { sig: '.size(amount)', text: 'Size of the reverb space; larger values give longer tails.' },
  roomsize: { sig: '.roomsize(amount)', text: 'Same as .size(): size of the reverb space.' },
  delay: {
    sig: '.delay(amount)',
    text: 'Echo: how loud the repeats are, 0 to 1. Set the spacing with .delaytime() and how long they last with .delayfeedback().',
    example: '.delay(0.4).delayfeedback(0.5)',
  },
  delaytime: { sig: '.delaytime(cycles)', text: 'Time between echoes, in cycles (0.25 is a quarter of a bar in 4/4).' },
  delayfeedback: {
    sig: '.delayfeedback(0..1)',
    text: 'How much of each echo is fed back into the next: higher values repeat longer. Keep it below 1.',
  },
  distort: {
    sig: '.distort(amount)',
    text: 'Distortion: overdrives the sound for grit and crunch. Small values warm it up; large ones are harsh. Turn the gain down as it gets louder.',
    example: '.distort(1.5).gain(0.5)',
  },
  shape: { sig: '.shape(0..1)', text: 'Waveshaping distortion; adds harmonics and loudness as it rises.' },
  crush: { sig: '.crush(bits)', text: 'Bit crusher: fewer bits sound more lo-fi and digital (16 is clean, 4 is very crunchy).' },
  coarse: { sig: '.coarse(factor)', text: 'Lowers the sample rate for an aliased, retro sound. 1 is unchanged.' },
  attack: {
    sig: '.attack(seconds)',
    text: 'How long each note takes to fade in. 0 is instant; larger values swell in, like a pad.',
  },
  decay: {
    sig: '.decay(seconds)',
    text: 'After the attack, how long the note takes to fall to its sustain level.',
  },
  sustain: {
    sig: '.sustain(0..1)',
    text: 'The level a held note stays at after the decay, as a fraction of its peak. 0 makes short plucks.',
  },
  release: {
    sig: '.release(seconds)',
    text: 'How long a note keeps sounding after it ends, fading out. Longer values let notes ring into each other.',
  },
  vib: { sig: '.vib(hz)', text: 'Vibrato: wobbles the pitch this many times per second.' },
  vibmod: { sig: '.vibmod(semitones)', text: 'Vibrato depth: how far the pitch wobbles, in semitones.' },
  fm: {
    sig: '.fm(index)',
    text: 'Frequency modulation depth: adds bell-like or metallic overtones to a synth wave. Pair with .fmh() and .fmdecay().',
    example: 'note("e4 g4").s("sine").fm(2).fmh(3)',
  },
  fmh: { sig: '.fmh(ratio)', text: 'FM harmonicity ratio: modulator frequency relative to the note pitch (2 or 3 for bells).' },
  fmdecay: { sig: '.fmdecay(seconds)', text: 'How quickly the FM brightness fades after the attack.' },
  orbit: {
    sig: '.orbit(number)',
    text: 'Sends the sound to an effect bus. Sounds on the same orbit share one reverb and delay; give parts their own orbit to keep their effects apart.',
  },
  slow: {
    sig: '.slow(factor)',
    text: 'Stretches the pattern over more cycles: .slow(2) plays it at half speed, taking two cycles.',
    example: 'note("<c3 f3>").slow(2)',
  },
  fast: { sig: '.fast(factor)', text: 'Squeezes the pattern: .fast(2) plays it twice per cycle.' },
  density: { sig: '.density(factor)', text: 'Same as .fast(): plays the pattern this many times per cycle.' },
  late: {
    sig: '.late(cycles)',
    text: 'Shifts the pattern later in time by this many cycles (0.01 is a tiny nudge, good for a lazy feel).',
  },
  early: { sig: '.early(cycles)', text: 'Shifts the pattern earlier in time by this many cycles.' },
  struct: {
    sig: '.struct("pattern")',
    text: 'Gives the pattern a new rhythm: it plays only where the struct pattern has an x (or true), and rests elsewhere.',
    example: 'note("c2").struct("x ~ x x ~ x ~ ~")',
  },
  mask: { sig: '.mask("pattern")', text: 'Silences the steps where the mask pattern is 0 (or ~), keeping the rest.' },
  range: {
    sig: '.range(min, max)',
    text: 'Scales a signal (sine, saw, perlin…), which normally moves between 0 and 1, to move between min and max instead.',
    example: 'sine.range(300, 3000)',
  },
  segment: { sig: '.segment(steps)', text: 'Samples a continuous signal this many times per cycle, turning it into steps.' },
  rev: { sig: '.rev()', text: 'Plays each cycle of the pattern backwards.' },
  jux: { sig: '.jux(fn)', text: 'Plays the pattern twice, hard left and hard right, with the function applied to the right side.' },
  every: { sig: '.every(n, fn)', text: 'Applies the function only once every n cycles.' },
  sometimesBy: { sig: '.sometimesBy(0..1, fn)', text: 'Applies the function to this fraction of the events, at random.', example: '.sometimesBy(0.3, x => x.add(note(12)))' },
  off: { sig: '.off(time, fn)', text: 'Adds a copy of the pattern shifted later by `time` (in cycles), with the function applied.', example: '.off(1/8, x => x.add(note(7)))' },
  swingBy: { sig: '.swingBy(amount, n)', text: 'Swing: delays every other step by `amount` of a step, in n groups per cycle.', example: '.swingBy(1/6, 4)' },
  arp: { sig: '.arp("pattern")', text: 'Plays the notes of each chord one at a time, in the order given (up, down, 0 2 1…).' },
  chord: { sig: '.chord("names")', text: 'Sets the chords to play, by name (Am7, Dm7, G7); with n(), n picks chord tones in order: an arpeggio.' },
  vowel: { sig: '.vowel("a e i o u")', text: 'A vowel-shaped filter, so a sound seems to say a, e, i, o or u.' },
  sometimes: { sig: '.sometimes(fn)', text: 'Applies the function to about half of the events, at random.' },
  degrade: { sig: '.degrade()', text: 'Randomly drops about half of the events.' },
  degradeBy: { sig: '.degradeBy(0..1)', text: 'Randomly drops this fraction of the events.' },
  ply: { sig: '.ply(n)', text: 'Repeats each event n times within its own step.' },
  chop: { sig: '.chop(n)', text: 'Cuts each sample into n pieces played in a row.' },
  speed: { sig: '.speed(rate)', text: 'Playback speed of a sample: 2 is an octave up and twice as fast, negative plays it backwards.' },
  begin: { sig: '.begin(0..1)', text: 'Where in the sample to start playing, as a fraction of its length.' },
  end: { sig: '.end(0..1)', text: 'Where in the sample to stop, as a fraction of its length.' },
  clip: { sig: '.clip(factor)', text: 'Multiplies each note’s length: below 1 makes notes shorter, above 1 lets them overlap.' },
  legato: { sig: '.legato(factor)', text: 'Same as .clip(): scales each note’s length.' },
  add: { sig: '.add(amount)', text: 'Adds to every value. To move notes, add a note: note("c3 e3").add(note(12)) is an octave higher (a bare .add(12) leaves notes as they are).' },
  sub: { sig: '.sub(amount)', text: 'Subtracts from every value.' },
  mul: { sig: '.mul(amount)', text: 'Multiplies every value.' },
  transpose: { sig: '.transpose(semitones)', text: 'Moves the notes up (or down, negative) by this many semitones.' },
  octave: {
    sig: '.octave(n)',
    text: 'Moves the notes up (or down, negative) by this many octaves, on a synth and on a sampled sound alike, and on each note of a chord. A sound with no note, like a drum, stays as it is. (Strudel moves synths only.)',
    example: 'note("c3 e3 g3").s("piano").octave(1)',
  },
  color: { sig: '.color("css colour")', text: 'Colour for this part in visual feedback. Doesn’t change the sound.' },
} satisfies Record<string, DocEntry>;
/** The names MUSIC_METHODS documents. */
export type MusicMethodName = keyof typeof MUSIC_METHODS_TABLE;
export const MUSIC_METHODS: Record<string, DocEntry> = MUSIC_METHODS_TABLE;

/** Mini-notation: the symbols inside pattern strings like "bd [~ sd]*2". */
const ALTERNATE: DocEntry = {
  sig: '<a b c>',
  text: 'Plays one of these per cycle, in turn: a in the first cycle, b in the next, and so on.',
  example: 'note("<c3 f3 g3>")',
};

/** <...> with a comma at its own level. */
export const ALTERNATE_LAYERS: DocEntry = {
  sig: '<a b, c d>',
  text: 'Several turn-taking lines at once: each part between commas takes its own turn per cycle, and the parts play together.',
  example: 'note("<c3 f3, e3 a3>")',
};

const POLYMETER: DocEntry = {
  sig: '{a b c}%n',
  text: 'Steps of a fixed length that run across the cycle: {a b c}%4 plays four steps per cycle, looping a b c, so the loop drifts against the bar.',
  example: '"{bd sd hh}%4"',
};

/** {...} with a comma at its own level. */
export const POLYMETER_LAYERS: DocEntry = {
  sig: '{a b, c d e}',
  text: 'Layers that all use the step length of the first one: here c d e plays at the speed of a b, so the two loops drift apart (polymeter).',
  example: '"{bd sd, hh hh hh}"',
};

/** Brackets with a comma inside: not a sequence but layers. Shown for [ and ] when the group has one. */
export const MINI_LAYERS: DocEntry = {
  sig: '[a, b]',
  text: 'Plays everything inside at the same time, as layers: [c3, e3, g3] is a chord. Without commas, [a b] would play them one after another instead.',
  example: 'note("[c3, e3, g3]")',
};

const MINI_TABLE = {
  '~': { sig: '~', text: 'A rest: a step where nothing plays.', example: '"bd ~ sd ~"' },
  '-': { sig: '-', text: 'A rest, same as ~.' },
  '*': { sig: 'x*n', text: 'Plays this step n times within its own space: faster.', example: '"hh*8"' },
  '/': { sig: 'x/n', text: 'Plays this step only once every n cycles: slower.', example: '"bd/2"' },
  '[': {
    sig: '[a b]',
    text: 'Fits the steps inside into one step, one after another: [sd sd] plays two snares in the time of one.',
    example: '"bd [sd sd]"',
  },
  ']': {
    sig: '[a b]',
    text: 'Fits the steps inside into one step, one after another: [sd sd] plays two snares in the time of one.',
    example: '"bd [sd sd]"',
  },
  '<': ALTERNATE,
  '>': ALTERNATE,
  '{': POLYMETER,
  '}': POLYMETER,
  ',': { sig: 'a, b', text: 'Plays both at the same time, as layers: a chord, or two rhythms together.', example: 'note("[c3,e3,g3]")' },
  '@': { sig: 'x@n', text: 'Makes this step n times as long as the others.', example: '"c3@3 e3"' },
  '!': { sig: 'x!n', text: 'Repeats this step n times, each taking a full step.', example: '"bd!3 sd"' },
  '?': { sig: 'x?', text: 'Plays this step only sometimes, at random (half the time; x?0.2 drops it 20% of the time).' },
  ':': { sig: 'name:n', text: 'Picks variant n of a sample: bd:0 is the first, bd:1 the next.', example: '"bd:3"' },
  '(': { sig: 'x(k,n)', text: 'Euclidean rhythm: spreads k hits as evenly as possible over n steps.', example: '"bd(3,8)"' },
  ')': { sig: 'x(k,n)', text: 'Euclidean rhythm: spreads k hits as evenly as possible over n steps.', example: '"bd(3,8)"' },
  '|': { sig: 'a | b', text: 'Picks one of the options at random each cycle.' },
  '%': { sig: '{a b c}%n', text: 'Plays the steps inside the braces n to a cycle, looping them: a short loop drifts against the beat.', example: '"{bd sd hh}%8"' },
  _: { sig: 'x _', text: 'Holds the previous step for one more step.' },
  '.': { sig: 'a . b', text: 'Splits the pattern into groups of equal length.' },
} satisfies Record<string, DocEntry>;
/** The names MINI documents. */
export type MiniSymbol = keyof typeof MINI_TABLE;
export const MINI: Record<string, DocEntry> = MINI_TABLE;

/** Sound names inside s("…") / .s("…"). */
const MUSIC_SOUNDS_TABLE = {
  bd: { sig: 'bd', text: 'Bass drum (kick): the low thump, usually on the beat.' },
  sd: { sig: 'sd', text: 'Snare drum: the crack, usually on beats 2 and 4.' },
  hh: { sig: 'hh', text: 'Closed hi-hat: a short tick that keeps time.' },
  oh: { sig: 'oh', text: 'Open hi-hat: a longer, washier hi-hat.' },
  cp: { sig: 'cp', text: 'Hand clap.' },
  rim: { sig: 'rim', text: 'Rimshot: a sharp click on the edge of the snare.' },
  lt: { sig: 'lt', text: 'Low tom.' },
  mt: { sig: 'mt', text: 'Mid tom.' },
  ht: { sig: 'ht', text: 'High tom.' },
  cr: { sig: 'cr', text: 'Crash cymbal: a big splash for the start of a section.' },
  ride: { sig: 'ride', text: 'Ride cymbal: a ringing ping for steady patterns.' },
  rd: { sig: 'rd', text: 'Ride cymbal.' },
  perc: { sig: 'perc', text: 'Assorted percussion.' },
  sh: { sig: 'sh', text: 'Shaker.' },
  cb: { sig: 'cb', text: 'Cowbell.' },
  tb: { sig: 'tb', text: 'Tambourine.' },
  sawtooth: { sig: 'sawtooth', text: 'Synth: a saw wave, bright and buzzy. The classic bass and lead sound; tame it with .lpf().' },
  square: { sig: 'square', text: 'Synth: a square wave, hollow and reedy, like old game consoles.' },
  triangle: { sig: 'triangle', text: 'Synth: a triangle wave, soft and flute-like.' },
  sine: { sig: 'sine', text: 'Synth: a sine wave, the purest tone. Round sub-bass or a soft bell.' },
  supersaw: { sig: 'supersaw', text: 'Synth: several detuned saw waves stacked, wide and shimmering (trance leads, big pads).' },
  white: { sig: 'white', text: 'Noise: white noise, a bright hiss. Good for risers and hi-hats.' },
  pink: { sig: 'pink', text: 'Noise: pink noise, a softer, rounder hiss than white.' },
  brown: { sig: 'brown', text: 'Noise: brown noise, a deep rumble.' },
  crackle: { sig: 'crackle', text: 'Noise: sparse random crackles, like vinyl dust.' },
  piano: { sig: 'piano', text: 'Sampled acoustic piano.' },
  bass: { sig: 'bass', text: 'Sampled bass.' },
  tom: { sig: 'tom', text: 'Orchestral tom drum (VCSL).' },
  tom_stick: { sig: 'tom_stick', text: 'Orchestral tom played with sticks (VCSL).' },
  tom2_stick: { sig: 'tom2_stick', text: 'A second, differently tuned orchestral tom played with sticks (VCSL).' },
  sus_cymbal: { sig: 'sus_cymbal', text: 'Suspended cymbal swell, rolled with mallets (VCSL).' },
  glockenspiel: { sig: 'glockenspiel', text: 'Glockenspiel: small bright metal bars (VCSL).' },
  vibraphone: { sig: 'vibraphone', text: 'Vibraphone: warm metal bars with a gentle shimmer (VCSL).' },
  vibraphone_bowed: { sig: 'vibraphone_bowed', text: 'Vibraphone bars played with a bow: long, glassy tones (VCSL).' },
  harp: { sig: 'harp', text: 'Harp (VCSL).' },
  marktrees: { sig: 'marktrees', text: 'Mark tree (bar chimes): a glittering sweep (VCSL).' },
  oceandrum: { sig: 'oceandrum', text: 'Ocean drum: rolling beads that sound like waves (VCSL).' },
  strumstick: { sig: 'strumstick', text: 'Strumstick: a small plucked folk string instrument (VCSL).' },
  pipeorgan_quiet: { sig: 'pipeorgan_quiet', text: 'Pipe organ, quiet stops (VCSL).' },
  bassdrum1: { sig: 'bassdrum1', text: 'Bass drum, concert (VCSL).' },
  bassdrum2: { sig: 'bassdrum2', text: 'A second concert bass drum, deeper (VCSL).' },
  hihat: { sig: 'hihat', text: 'Hi-hat (VCSL).' },
  clap: { sig: 'clap', text: 'Hand claps (VCSL).' },
  woodblock: { sig: 'woodblock', text: 'Woodblock: a dry wooden tock (VCSL).' },
  timpani: { sig: 'timpani', text: 'Timpani: tuned orchestral kettle drum (VCSL).' },
  timpani_roll: { sig: 'timpani_roll', text: 'Timpani roll: a rumbling swell (VCSL).' },
  gong: { sig: 'gong', text: 'Gong (VCSL).' },
  framedrum: { sig: 'framedrum', text: 'Frame drum: a wide hand drum, low and soft (VCSL).' },
  marimba: { sig: 'marimba', text: 'Marimba: warm wooden bars (VCSL).' },
  fmpiano: { sig: 'fmpiano', text: 'FM electric piano: a bell-like Rhodes-style keyboard (VCSL).' },
  wineglass: { sig: 'wineglass', text: 'Wine glass: a rubbed glass ringing one pure tone (VCSL).' },
  tubularbells: { sig: 'tubularbells', text: 'Tubular bells: church-bell chimes (VCSL).' },
  triangles: { sig: 'triangles', text: 'Orchestral triangle (VCSL).' },
  tom_rim: { sig: 'tom_rim', text: 'Orchestral tom struck on the rim: a dry click (VCSL).' },
  tom_mallet: { sig: 'tom_mallet', text: 'Orchestral tom played with soft mallets (VCSL).' },
  tambourine: { sig: 'tambourine', text: 'Tambourine (VCSL).' },
  slapstick: { sig: 'slapstick', text: 'Slapstick: two boards slapped together, a whip crack (VCSL).' },
  sax: { sig: 'sax', text: 'Saxophone (VCSL).' },
  darbuka: { sig: 'darbuka', text: 'Darbuka: a goblet hand drum; doum is low, tek and ka high (VCSL).' },
  dantranh: { sig: 'dantranh', text: 'Đàn tranh: Vietnamese zither, plucked (VCSL).' },
  dantranh_tremolo: { sig: 'dantranh_tremolo', text: 'Đàn tranh played tremolo, the string picked fast (VCSL).' },
  cajon: { sig: 'cajon', text: 'Cajón: a box drum you sit on and slap (VCSL).' },
  cabasa: { sig: 'cabasa', text: 'Cabasa: beads rattled on a metal surface, a shaker (VCSL).' },
  brakedrum: { sig: 'brakedrum', text: 'Brake drum: a car brake drum struck like a bell, harsh and metallic (VCSL).' },
  belltree: { sig: 'belltree', text: 'Bell tree: a stack of bells swept in a glittering run (VCSL).' },
  anvil: { sig: 'anvil', text: 'Anvil: struck steel, a hard ring (VCSL).' },
} satisfies Record<string, DocEntry>;
/** The names MUSIC_SOUNDS documents. */
export type MusicSoundName = keyof typeof MUSIC_SOUNDS_TABLE;
export const MUSIC_SOUNDS: Record<string, DocEntry> = MUSIC_SOUNDS_TABLE;

/** Drum-machine names for .bank(): a fallback description by prefix. */
export function bankEntry(name: string, templates: DocsTemplates = EN_TEMPLATES): DocEntry | null {
  const m = /^(Roland|Linn|Korg|Akai|Boss|Yamaha|Casio|Emu|Oberheim|Alesis|Simmons|Sequential)/i.exec(name);
  if (!m) return null;
  return { sig: name, text: fill(templates.bank, { name }) };
}

const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

/** A note name like c3, eb4, f#2, or a MIDI number, described as a pitch. */
export function noteEntry(token: string, templates: DocsTemplates = EN_TEMPLATES): DocEntry | null {
  const m = /^([a-gA-G])([#sb]*)(-?\d)?$/.exec(token);
  if (m) {
    const base = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[m[1].toLowerCase() as 'c'];
    const shift = [...m[2]].reduce((n, ch) => n + (ch === 'b' ? -1 : 1), 0);
    const octave = m[3] === undefined ? 3 : Number(m[3]);
    const midi = (octave + 1) * 12 + base + shift;
    const name = m[1].toUpperCase() + m[2].replaceAll('#', '♯').replaceAll('s', '♯').replaceAll('b', '♭');
    return {
      sig: token,
      text: fill(m[3] === undefined ? templates.noteNoOctave : templates.note, { name: name + (m[3] ?? ''), midi }),
    };
  }
  if (/^\d+(\.\d+)?$/.test(token)) {
    const midi = Number(token);
    if (midi < 0 || midi > 127) return null;
    const r = Math.round(midi);
    return { sig: token, text: fill(templates.midi, { token, name: `${NOTE_NAMES[((r % 12) + 12) % 12]}${Math.floor(r / 12) - 1}` }) };
  }
  return null;
}

/** Built-in WebAudio synths and noise generators (always available without loading any sample map). */
export const SYNTH_SOUNDS: readonly string[] = [
  'sawtooth', 'square', 'triangle', 'sine', 'supersaw', 'white', 'pink', 'brown', 'crackle',
];

const VCSL_MORE_SOUNDS: readonly string[] = [
  'ballwhistle', 'bongo', 'conga', 'timpani2', 'tom2_mallet', 'tom2_rim', 'recorder_alto_stacc', 'recorder_alto_vib',
  'recorder_alto_sus', 'recorder_bass_stacc', 'recorder_bass_vib', 'recorder_bass_sus', 'recorder_soprano_stacc',
  'recorder_soprano_sus', 'recorder_tenor_stacc', 'recorder_tenor_vib', 'recorder_tenor_sus', 'pipeorgan_loud_pedal',
  'pipeorgan_loud', 'pipeorgan_quiet_pedal', 'organ_4inch', 'organ_8inch', 'organ_full', 'trainwhistle', 'harmonica',
  'harmonica_soft', 'harmonica_vib', 'super64', 'super64_acc', 'super64_vib', 'siren', 'didgeridoo', 'saxello',
  'saxello_stacc', 'saxello_vib', 'sax_stacc', 'sax_vib', 'folkharp', 'dantranh_vibrato', 'clavisynth',
  'wineglass_slow', 'agogo', 'balafon_hard', 'balafon_soft', 'balafon', 'clash', 'clash2', 'clave', 'cowbell',
  'fingercymbal', 'flexatone', 'gong2', 'guiro', 'handbells', 'handchimes', 'ratchet', 'sleighbells', 'slitdrum',
  'sus_cymbal2', 'tambourine2', 'tubularbells2', 'vibraphone_soft', 'vibraslap', 'xylophone_hard_pp',
  'xylophone_hard_ff', 'xylophone_medium_ff', 'xylophone_medium_pp', 'xylophone_soft_pp', 'xylophone_soft_ff',
];

/** All comma-free VCSL sound names (`vcsl.json`, CC0 1.0), both documented and completion-only. */
export const VCSL_SOUNDS: readonly string[] = [
  ...Object.entries(MUSIC_SOUNDS)
    .filter(([, entry]) => entry.text.includes('(VCSL)'))
    .map(([name]) => name),
  ...VCSL_MORE_SOUNDS,
];

/**
 * Sound names loaded by default sample maps that have no entry in MUSIC_SOUNDS, offered by completion without a
 * description. VCSL sounds in folders with a comma are left out: they stay silent (see sampleMaps.ts).
 */
export const MUSIC_MORE_SOUNDS: readonly string[] = [
  // Dirt-Samples
  'casio', 'crow', 'insect', 'wind', 'jazz', 'metal', 'east', 'space', 'numbers',
  // VCSL
  ...VCSL_MORE_SOUNDS,
];

/** Drum machines in Strudel's tidal-drum-machines sample map, for .bank("…"). */
export const BANKS: readonly string[] = [
  'AJKPercusyn', 'AkaiLinn', 'AkaiMPC60', 'AkaiXR10', 'AlesisHR16', 'AlesisSR16', 'BossDR110', 'BossDR220',
  'BossDR55', 'BossDR550', 'CasioRZ1', 'CasioSK1', 'CasioVL1', 'DoepferMS404', 'EmuDrumulator', 'EmuModular',
  'EmuSP12', 'KorgDDM110', 'KorgKPR77', 'KorgKR55', 'KorgKRZ', 'KorgM1', 'KorgMinipops', 'KorgPoly800', 'KorgT3',
  'Linn9000', 'LinnDrum', 'LinnLM1', 'LinnLM2', 'MFB512', 'MPC1000', 'MoogConcertMateMG1', 'OberheimDMX',
  'RhodesPolaris', 'RhythmAce', 'RolandCompurhythm1000', 'RolandCompurhythm78', 'RolandCompurhythm8000',
  'RolandD110', 'RolandD70', 'RolandDDR30', 'RolandJD990', 'RolandMC202', 'RolandMC303', 'RolandMT32', 'RolandR8',
  'RolandS50', 'RolandSH09', 'RolandSystem100', 'RolandTR505', 'RolandTR606', 'RolandTR626', 'RolandTR707',
  'RolandTR727', 'RolandTR808', 'RolandTR909', 'SakataDPM48', 'SequentialCircuitsDrumtracks',
  'SequentialCircuitsTom', 'SergeModular', 'SimmonsSDS400', 'SimmonsSDS5', 'SoundmastersR88',
  'UnivoxMicroRhythmer12', 'ViscoSpaceDrum', 'XdrumLM8953', 'YamahaRM50', 'YamahaRX21', 'YamahaRX5', 'YamahaRY30',
  'YamahaTG33',
];

/** Scale names for .scale("root:name"), with ":" for the spaces in a name (C:minor:pentatonic). */
const SCALES_TABLE = {
  major: 'The bright, everyday scale (do re mi).',
  minor: 'The natural minor scale: darker and sadder than major.',
  dorian: 'Minor with a raised 6th: minor but hopeful, common in funk and jazz.',
  phrygian: 'Minor with a lowered 2nd: tense, with a Spanish or metal flavour.',
  lydian: 'Major with a raised 4th: dreamy and floating, common in film music.',
  mixolydian: 'Major with a lowered 7th: bluesy, rock-like.',
  locrian: 'The darkest mode: unstable, rarely the key of a whole song.',
  'harmonic:minor': 'Minor with a raised 7th: dramatic and a little exotic.',
  'melodic:minor': 'Minor with a raised 6th and 7th: smooth and jazzy.',
  'major:pentatonic': 'Five notes of major: nothing clashes; sounds folk or pop.',
  'minor:pentatonic': 'Five notes of minor: the rock and blues soloing scale.',
  'minor:blues': 'Minor pentatonic plus the "blue" note: gritty blues.',
  chromatic: 'All twelve notes.',
  'whole:tone': 'Six notes a whole step apart: blurry and dreamlike.',
} satisfies Record<string, string>;
/** The names SCALES documents. */
export type ScaleName = keyof typeof SCALES_TABLE;
export const SCALES: Record<string, string> = SCALES_TABLE;
