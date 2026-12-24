# Cymal language reference

<!-- Generated from the editor's docs by apps/cymal/src/language/. Do not edit by hand: run `pnpm --filter @cymal/playground reference`. -->

Also in: [繁體中文](LANGUAGE-REFERENCE.zh-TW.md)

What Cymal promises about its language, how a snippet is put together, and every name Cymal's editor completes and explains, with the same signature and text as its tooltips.

## Contents

- [Stability](#stability)
- [Snippet structure](#snippets)
- [Music: functions](#functions)
- [Music: pattern methods](#methods)
- [Music: mini-notation](#mini-notation)
- [Music: scales](#scales)
- [Music: sounds](#sounds)
- [Visuals: globals](#visual-globals)
- [Visuals: sources](#visual-sources)
- [Visuals: methods](#visual-methods)

<a id="stability"></a>

## Stability

- Code that uses only the names below keeps working, and keeps sounding and looking the same, across 1.x.
- Groups marked *provisional* (the advanced `fxlang` 3D, raymarching and flow primitives) may still change before 1.0.
- Other functions and methods of the underlying Strudel evaluator may work, but sit outside this promise.

<a id="snippets"></a>

## Snippet structure

A Cymal snippet is JavaScript evaluated in a shared scope for music and visuals:

- **Tempo:** call `setcps(cyclesPerSecond)` or `setcpm(cyclesPerMinute)` at the top.
- **Music:** use `$:` / `$name:` labeled blocks (stacked automatically), or end with a top-level pattern expression (`stack(...)`, `arrange(...)`, `note(...)`, `s(...)`). A snippet with only a visual plays silence.
- **Visual:** end a visual chain with `.out()` to replace the active Visual preset. Intermediate visual stages stay unbounded HDR; output is clamped to `[0, 1]` once at `.out()`.

<a id="functions"></a>

## Music: functions

Called on their own, to start a pattern, combine patterns, set the tempo or make a signal.

### Pattern constructors

- <a id="fn-s"></a>**`s("sounds")`**: Plays sounds by name, one per step of the pattern: samples (bd, sd, hh…) or synth waveforms (sawtooth, sine…).

  ```js
  s("bd sd bd sd")
  ```

- <a id="fn-sound"></a>**`sound("sounds")`**: Same as s(): plays sounds by name, one per step of the pattern.

- <a id="fn-note"></a>**`note("notes")`**: Plays pitches. Notes are names with an octave (c3, eb4, f#2) or MIDI numbers (60 = middle C). Pick the instrument with .s().

  ```js
  note("c3 eb3 g3").s("piano")
  ```

- <a id="fn-n"></a>**`n("numbers")`**: Picks by number: a sample variant of the sound (bd:0, bd:1…), or a scale degree when .scale() is used.

- <a id="fn-chord"></a>**`chord("symbols")`**: A pattern of chord symbols (C, Am7, F^7…). Add .voicing() to turn each chord into notes that play.

  ```js
  chord("<C Am F G>").voicing()
  ```

- <a id="fn-pure"></a>**`pure(value)`**: A pattern that repeats one value every cycle.

- <a id="fn-silence"></a>**`silence`**: A pattern that plays nothing. Handy to mute a layer.

### Combinators

- <a id="fn-stack"></a>**`stack(a, b, …)`**: Plays several patterns at the same time, as layers: drums, bass and chords together.

  ```js
  stack(s("bd*4"), note("c2").s("sawtooth"))
  ```

- <a id="fn-cat"></a>**`cat(a, b, …)`**: Plays patterns one after another, one per cycle.

- <a id="fn-slowcat"></a>**`slowcat(a, b, …)`**: Plays patterns one after another, one per cycle (same as cat).

- <a id="fn-fastcat"></a>**`fastcat(a, b, …)`**: Squeezes the patterns into one cycle, one after another.

- <a id="fn-arrange"></a>**`arrange([cycles, pattern], …)`**: Lays out a song: each pattern plays for its number of cycles, then the next one.

  ```js
  arrange([8, verse], [8, chorus])
  ```

### Tempo

- <a id="fn-setcps"></a>**`setcps(cycles per second)`**: Sets the tempo as cycles per second. Write it as setcps(bpm / 60 / beats), with beats the number of beats in a cycle: setcps(120 / 60 / 4) is 120 BPM with 4 beats a cycle. Written another way, a cycle counts as 4 beats.

  ```js
  setcps(120 / 60 / 4)  // 120 BPM
  ```

- <a id="fn-setcpm"></a>**`setcpm(cycles per minute)`**: Sets the tempo as cycles per minute. In 4/4, cycles per minute = BPM / 4.

### Continuous signals

- <a id="fn-sine"></a>**`sine`**: A smooth wave that rises and falls once per cycle, from 0 to 1. Use it to move a value over time.

  ```js
  .lpf(sine.range(400, 2000).slow(4))
  ```

- <a id="fn-cosine"></a>**`cosine`**: Like sine, a quarter of a cycle later.

- <a id="fn-saw"></a>**`saw`**: A ramp that rises from 0 to 1 over each cycle, then jumps back.

- <a id="fn-isaw"></a>**`isaw`**: A ramp that falls from 1 to 0 over each cycle.

- <a id="fn-tri"></a>**`tri`**: A wave that rises and falls in straight lines, 0 to 1 and back, once per cycle.

- <a id="fn-perlin"></a>**`perlin`**: Smooth random wandering between 0 and 1. Good for small, natural-sounding drift.

  ```js
  .gain(perlin.range(0.6, 0.9))
  ```

- <a id="fn-rand"></a>**`rand`**: A new random value between 0 and 1 for every event.

<a id="methods"></a>

## Music: pattern methods

Called on a pattern, as in `s("bd sd").gain(0.8)`.

### Sound and pitch

- <a id="method-s"></a>**`.s("sound")`**: Chooses the instrument for these notes: a synth waveform (sawtooth, triangle, sine) or a sampled one (piano…).

  ```js
  note("c3 e3").s("triangle")
  ```

- <a id="method-sound"></a>**`.sound("sound")`**: Same as .s(): chooses the instrument for these notes.

- <a id="method-n"></a>**`.n("numbers")`**: Picks a sample variant by number (0 is the first), or a scale degree with .scale().

- <a id="method-note"></a>**`.note("notes")`**: Sets the pitch of each event, by note name (c3, f#4) or MIDI number.

- <a id="method-bank"></a>**`.bank("name")`**: Uses the drum sounds of a particular drum machine, e.g. RolandTR808 or RolandTR909, for bd, sd, hh…

  ```js
  s("bd sd").bank("RolandTR909")
  ```

- <a id="method-chord"></a>**`.chord("names")`**: Sets the chords to play, by name (Am7, Dm7, G7); with n(), n picks chord tones in order: an arpeggio.

- <a id="method-voicing"></a>**`.voicing()`**: Turns chord symbols into notes, spread out the way a keyboard player would voice them.

  ```js
  chord("<C Am F G>").voicing().s("piano")
  ```

- <a id="method-scale"></a>**`.scale("root:mode")`**: Turns numbers into notes of a scale, so n("0 2 4") plays the first, third and fifth notes of it.

  ```js
  n("0 2 4").scale("C:minor")
  ```

- <a id="method-transpose"></a>**`.transpose(semitones)`**: Moves the notes up (or down, negative) by this many semitones.

- <a id="method-octave"></a>**`.octave(n)`**: Moves the notes up (or down, negative) by this many octaves, on a synth and on a sampled sound alike, and on each note of a chord. A sound with no note, like a drum, stays as it is. (Strudel moves synths only.)

  ```js
  note("c3 e3 g3").s("piano").octave(1)
  ```

- <a id="method-add"></a>**`.add(amount)`**: Adds to every value. To move notes, add a note: note("c3 e3").add(note(12)) is an octave higher (a bare .add(12) leaves notes as they are).

- <a id="method-sub"></a>**`.sub(amount)`**: Subtracts from every value.

- <a id="method-mul"></a>**`.mul(amount)`**: Multiplies every value.

### Level and stereo

- <a id="method-gain"></a>**`.gain(amount)`**: Volume. 1 is full level, 0.5 is quieter, 0 is silent. A pattern of values gives each step its own level.

  ```js
  s("hh*8").gain("0.3 0.15")
  ```

- <a id="method-velocity"></a>**`.velocity(0..1)`**: How hard each note is played, 0 to 1. Scales the volume.

- <a id="method-pan"></a>**`.pan(0..1)`**: Left–right position: 0 is left, 0.5 centre, 1 right.

- <a id="method-orbit"></a>**`.orbit(number)`**: Sends the sound to an effect bus. Sounds on the same orbit share one reverb and delay; give parts their own orbit to keep their effects apart.

### Filters

- <a id="method-lpf"></a>**`.lpf(hz)`**: Low-pass filter: lets the lows through and cuts the frequencies above this one. Lower values sound darker and more muffled.

  ```js
  .lpf(800)
  ```

- <a id="method-cutoff"></a>**`.cutoff(hz)`**: Same as .lpf(): low-pass filter frequency in Hz.

- <a id="method-lpq"></a>**`.lpq(amount)`**: Resonance of the low-pass filter: boosts the sound right at the cutoff. Higher values ring and whistle.

  ```js
  .lpf(600).lpq(8)
  ```

- <a id="method-resonance"></a>**`.resonance(amount)`**: Same as .lpq(): resonance of the low-pass filter.

- <a id="method-hpf"></a>**`.hpf(hz)`**: High-pass filter: cuts the frequencies below this one. Thins a sound out, e.g. to keep a pad out of the bass.

  ```js
  .hpf(300)
  ```

- <a id="method-bpf"></a>**`.bpf(hz)`**: Band-pass filter: keeps a band around this frequency and cuts above and below it.

- <a id="method-lpenv"></a>**`.lpenv(amount)`**: Filter envelope depth: how far the low-pass filter opens at the start of each note before settling. Gives a "wow" or a pluck.

- <a id="method-lpattack"></a>**`.lpattack(seconds)`**: How long the filter envelope takes to open at the start of each note.

- <a id="method-lpdecay"></a>**`.lpdecay(seconds)`**: How long the filter envelope takes to fall back after each note starts.

- <a id="method-vowel"></a>**`.vowel("a e i o u")`**: A vowel-shaped filter, so a sound seems to say a, e, i, o or u.

### Space and distortion

- <a id="method-room"></a>**`.room(amount)`**: Reverb: puts the sound in a space. 0 is dry; around 0.3 is a small room, near 1 a large hall.

  ```js
  .room(0.5)
  ```

- <a id="method-size"></a>**`.size(amount)`**: Size of the reverb space; larger values give longer tails.

- <a id="method-roomsize"></a>**`.roomsize(amount)`**: Same as .size(): size of the reverb space.

- <a id="method-delay"></a>**`.delay(amount)`**: Echo: how loud the repeats are, 0 to 1. Set the spacing with .delaytime() and how long they last with .delayfeedback().

  ```js
  .delay(0.4).delayfeedback(0.5)
  ```

- <a id="method-delaytime"></a>**`.delaytime(cycles)`**: Time between echoes, in cycles (0.25 is a quarter of a bar in 4/4).

- <a id="method-delayfeedback"></a>**`.delayfeedback(0..1)`**: How much of each echo is fed back into the next: higher values repeat longer. Keep it below 1.

- <a id="method-distort"></a>**`.distort(amount)`**: Distortion: overdrives the sound for grit and crunch. Small values warm it up; large ones are harsh. Turn the gain down as it gets louder.

  ```js
  .distort(1.5).gain(0.5)
  ```

- <a id="method-shape"></a>**`.shape(0..1)`**: Waveshaping distortion; adds harmonics and loudness as it rises.

- <a id="method-crush"></a>**`.crush(bits)`**: Bit crusher: fewer bits sound more lo-fi and digital (16 is clean, 4 is very crunchy).

- <a id="method-coarse"></a>**`.coarse(factor)`**: Lowers the sample rate for an aliased, retro sound. 1 is unchanged.

### Envelope and modulation

- <a id="method-attack"></a>**`.attack(seconds)`**: How long each note takes to fade in. 0 is instant; larger values swell in, like a pad.

- <a id="method-decay"></a>**`.decay(seconds)`**: After the attack, how long the note takes to fall to its sustain level.

- <a id="method-sustain"></a>**`.sustain(0..1)`**: The level a held note stays at after the decay, as a fraction of its peak. 0 makes short plucks.

- <a id="method-release"></a>**`.release(seconds)`**: How long a note keeps sounding after it ends, fading out. Longer values let notes ring into each other.

- <a id="method-vib"></a>**`.vib(hz)`**: Vibrato: wobbles the pitch this many times per second.

- <a id="method-vibmod"></a>**`.vibmod(semitones)`**: Vibrato depth: how far the pitch wobbles, in semitones.

- <a id="method-fm"></a>**`.fm(index)`**: Frequency modulation depth: adds bell-like or metallic overtones to a synth wave. Pair with .fmh() and .fmdecay().

  ```js
  note("e4 g4").s("sine").fm(2).fmh(3)
  ```

- <a id="method-fmh"></a>**`.fmh(ratio)`**: FM harmonicity ratio: modulator frequency relative to the note pitch (2 or 3 for bells).

- <a id="method-fmdecay"></a>**`.fmdecay(seconds)`**: How quickly the FM brightness fades after the attack.

### Sample playback

- <a id="method-begin"></a>**`.begin(0..1)`**: Where in the sample to start playing, as a fraction of its length.

- <a id="method-end"></a>**`.end(0..1)`**: Where in the sample to stop, as a fraction of its length.

- <a id="method-speed"></a>**`.speed(rate)`**: Playback speed of a sample: 2 is an octave up and twice as fast, negative plays it backwards.

- <a id="method-chop"></a>**`.chop(n)`**: Cuts each sample into n pieces played in a row.

- <a id="method-clip"></a>**`.clip(factor)`**: Multiplies each note’s length: below 1 makes notes shorter, above 1 lets them overlap.

- <a id="method-legato"></a>**`.legato(factor)`**: Same as .clip(): scales each note’s length.

### Timing and structure

- <a id="method-slow"></a>**`.slow(factor)`**: Stretches the pattern over more cycles: .slow(2) plays it at half speed, taking two cycles.

  ```js
  note("<c3 f3>").slow(2)
  ```

- <a id="method-fast"></a>**`.fast(factor)`**: Squeezes the pattern: .fast(2) plays it twice per cycle.

- <a id="method-density"></a>**`.density(factor)`**: Same as .fast(): plays the pattern this many times per cycle.

- <a id="method-early"></a>**`.early(cycles)`**: Shifts the pattern earlier in time by this many cycles.

- <a id="method-late"></a>**`.late(cycles)`**: Shifts the pattern later in time by this many cycles (0.01 is a tiny nudge, good for a lazy feel).

- <a id="method-struct"></a>**`.struct("pattern")`**: Gives the pattern a new rhythm: it plays only where the struct pattern has an x (or true), and rests elsewhere.

  ```js
  note("c2").struct("x ~ x x ~ x ~ ~")
  ```

- <a id="method-mask"></a>**`.mask("pattern")`**: Silences the steps where the mask pattern is 0 (or ~), keeping the rest.

- <a id="method-rev"></a>**`.rev()`**: Plays each cycle of the pattern backwards.

- <a id="method-ply"></a>**`.ply(n)`**: Repeats each event n times within its own step.

- <a id="method-arp"></a>**`.arp("pattern")`**: Plays the notes of each chord one at a time, in the order given (up, down, 0 2 1…).

- <a id="method-swingBy"></a>**`.swingBy(amount, n)`**: Swing: delays every other step by `amount` of a step, in n groups per cycle.

  ```js
  .swingBy(1/6, 4)
  ```

### Signals and randomness

- <a id="method-range"></a>**`.range(min, max)`**: Scales a signal (sine, saw, perlin…), which normally moves between 0 and 1, to move between min and max instead.

  ```js
  sine.range(300, 3000)
  ```

- <a id="method-segment"></a>**`.segment(steps)`**: Samples a continuous signal this many times per cycle, turning it into steps.

- <a id="method-every"></a>**`.every(n, fn)`**: Applies the function only once every n cycles.

- <a id="method-sometimes"></a>**`.sometimes(fn)`**: Applies the function to about half of the events, at random.

- <a id="method-sometimesBy"></a>**`.sometimesBy(0..1, fn)`**: Applies the function to this fraction of the events, at random.

  ```js
  .sometimesBy(0.3, x => x.add(note(12)))
  ```

- <a id="method-degrade"></a>**`.degrade()`**: Randomly drops about half of the events.

- <a id="method-degradeBy"></a>**`.degradeBy(0..1)`**: Randomly drops this fraction of the events.

- <a id="method-off"></a>**`.off(time, fn)`**: Adds a copy of the pattern shifted later by `time` (in cycles), with the function applied.

  ```js
  .off(1/8, x => x.add(note(7)))
  ```

- <a id="method-jux"></a>**`.jux(fn)`**: Plays the pattern twice, hard left and hard right, with the function applied to the right side.

### Visual metadata

- <a id="method-color"></a>**`.color("css colour")`**: Colour for this part in visual feedback. Doesn’t change the sound.

<a id="mini-notation"></a>

## Music: mini-notation

Written inside the quotes of a pattern string, as in `s("bd*2 [sd sd]")`.

### Symbols

- <a id="mini-u7e"></a>**`~`**: A rest: a step where nothing plays.

  ```js
  "bd ~ sd ~"
  ```

- <a id="mini-u2d"></a>**`-`**: A rest, same as ~.

- <a id="mini-u2a"></a>**`x*n`**: Plays this step n times within its own space: faster.

  ```js
  "hh*8"
  ```

- <a id="mini-u2f"></a>**`x/n`**: Plays this step only once every n cycles: slower.

  ```js
  "bd/2"
  ```

- <a id="mini-u5b"></a>**`[a b]`**: Fits the steps inside into one step, one after another: [sd sd] plays two snares in the time of one.

  ```js
  "bd [sd sd]"
  ```

- <a id="mini-u3c"></a>**`<a b c>`**: Plays one of these per cycle, in turn: a in the first cycle, b in the next, and so on.

  ```js
  note("<c3 f3 g3>")
  ```

- <a id="mini-u7b"></a>**`{a b c}%n`**: Steps of a fixed length that run across the cycle: {a b c}%4 plays four steps per cycle, looping a b c, so the loop drifts against the bar.

  ```js
  "{bd sd hh}%4"
  ```

- <a id="mini-u2c"></a>**`a, b`**: Plays both at the same time, as layers: a chord, or two rhythms together.

  ```js
  note("[c3,e3,g3]")
  ```

- <a id="mini-u40"></a>**`x@n`**: Makes this step n times as long as the others.

  ```js
  "c3@3 e3"
  ```

- <a id="mini-u21"></a>**`x!n`**: Repeats this step n times, each taking a full step.

  ```js
  "bd!3 sd"
  ```

- <a id="mini-u3f"></a>**`x?`**: Plays this step only sometimes, at random (half the time; x?0.2 drops it 20% of the time).

- <a id="mini-u3a"></a>**`name:n`**: Picks variant n of a sample: bd:0 is the first, bd:1 the next.

  ```js
  "bd:3"
  ```

- <a id="mini-u28"></a>**`x(k,n)`**: Euclidean rhythm: spreads k hits as evenly as possible over n steps.

  ```js
  "bd(3,8)"
  ```

- <a id="mini-u7c"></a>**`a | b`**: Picks one of the options at random each cycle.

- <a id="mini-u25"></a>**`{a b c}%n`**: Plays the steps inside the braces n to a cycle, looping them: a short loop drifts against the beat.

  ```js
  "{bd sd hh}%8"
  ```

- <a id="mini-_"></a>**`x _`**: Holds the previous step for one more step.

- <a id="mini-."></a>**`a . b`**: Splits the pattern into groups of equal length.

<a id="scales"></a>

## Music: scales

Names for `.scale("root:name")`, as in `n("0 2 4").scale("C:minor")`.

### Scales

| Name | What it is |
| --- | --- |
| <a id="scale-major"></a>`major` | The bright, everyday scale (do re mi). |
| <a id="scale-minor"></a>`minor` | The natural minor scale: darker and sadder than major. |
| <a id="scale-dorian"></a>`dorian` | Minor with a raised 6th: minor but hopeful, common in funk and jazz. |
| <a id="scale-phrygian"></a>`phrygian` | Minor with a lowered 2nd: tense, with a Spanish or metal flavour. |
| <a id="scale-lydian"></a>`lydian` | Major with a raised 4th: dreamy and floating, common in film music. |
| <a id="scale-mixolydian"></a>`mixolydian` | Major with a lowered 7th: bluesy, rock-like. |
| <a id="scale-locrian"></a>`locrian` | The darkest mode: unstable, rarely the key of a whole song. |
| <a id="scale-harmonicu3aminor"></a>`harmonic:minor` | Minor with a raised 7th: dramatic and a little exotic. |
| <a id="scale-melodicu3aminor"></a>`melodic:minor` | Minor with a raised 6th and 7th: smooth and jazzy. |
| <a id="scale-majoru3apentatonic"></a>`major:pentatonic` | Five notes of major: nothing clashes; sounds folk or pop. |
| <a id="scale-minoru3apentatonic"></a>`minor:pentatonic` | Five notes of minor: the rock and blues soloing scale. |
| <a id="scale-minoru3ablues"></a>`minor:blues` | Minor pentatonic plus the "blue" note: gritty blues. |
| <a id="scale-chromatic"></a>`chromatic` | All twelve notes. |
| <a id="scale-wholeu3atone"></a>`whole:tone` | Six notes a whole step apart: blurry and dreamlike. |

<a id="sounds"></a>

## Music: sounds

Names for `s("…")`. Licences and sources are in [CREDITS.md](CREDITS.md).

### Built-in drum kit (MIT)

| Name | What it is |
| --- | --- |
| <a id="sound-bd"></a>`bd` | Bass drum (kick): the low thump, usually on the beat. |
| <a id="sound-sd"></a>`sd` | Snare drum: the crack, usually on beats 2 and 4. |
| <a id="sound-rim"></a>`rim` | Rimshot: a sharp click on the edge of the snare. |
| <a id="sound-cp"></a>`cp` | Hand clap. |
| <a id="sound-lt"></a>`lt` | Low tom. |
| <a id="sound-mt"></a>`mt` | Mid tom. |
| <a id="sound-ht"></a>`ht` | High tom. |
| <a id="sound-hh"></a>`hh` | Closed hi-hat: a short tick that keeps time. |
| <a id="sound-oh"></a>`oh` | Open hi-hat: a longer, washier hi-hat. |
| <a id="sound-cr"></a>`cr` | Crash cymbal: a big splash for the start of a section. |
| <a id="sound-rd"></a>`rd` | Ride cymbal. |
| <a id="sound-cb"></a>`cb` | Cowbell. |

### Bass (MIT)

| Name | What it is |
| --- | --- |
| <a id="sound-bass"></a>`bass` | Sampled bass. |

### Synths and noise

| Name | What it is |
| --- | --- |
| <a id="sound-sawtooth"></a>`sawtooth` | Synth: a saw wave, bright and buzzy. The classic bass and lead sound; tame it with .lpf(). |
| <a id="sound-square"></a>`square` | Synth: a square wave, hollow and reedy, like old game consoles. |
| <a id="sound-triangle"></a>`triangle` | Synth: a triangle wave, soft and flute-like. |
| <a id="sound-sine"></a>`sine` | Synth: a sine wave, the purest tone. Round sub-bass or a soft bell. |
| <a id="sound-supersaw"></a>`supersaw` | Synth: several detuned saw waves stacked, wide and shimmering (trance leads, big pads). |
| <a id="sound-white"></a>`white` | Noise: white noise, a bright hiss. Good for risers and hi-hats. |
| <a id="sound-pink"></a>`pink` | Noise: pink noise, a softer, rounder hiss than white. |
| <a id="sound-brown"></a>`brown` | Noise: brown noise, a deep rumble. |
| <a id="sound-crackle"></a>`crackle` | Noise: sparse random crackles, like vinyl dust. |

### Piano (CC BY 3.0)

| Name | What it is |
| --- | --- |
| <a id="sound-piano"></a>`piano` | Sampled acoustic piano. |

### VCSL (CC0 1.0)

| Name | What it is |
| --- | --- |
| <a id="sound-tom"></a>`tom` | Orchestral tom drum (VCSL). |
| <a id="sound-tom_stick"></a>`tom_stick` | Orchestral tom played with sticks (VCSL). |
| <a id="sound-tom2_stick"></a>`tom2_stick` | A second, differently tuned orchestral tom played with sticks (VCSL). |
| <a id="sound-sus_cymbal"></a>`sus_cymbal` | Suspended cymbal swell, rolled with mallets (VCSL). |
| <a id="sound-glockenspiel"></a>`glockenspiel` | Glockenspiel: small bright metal bars (VCSL). |
| <a id="sound-vibraphone"></a>`vibraphone` | Vibraphone: warm metal bars with a gentle shimmer (VCSL). |
| <a id="sound-vibraphone_bowed"></a>`vibraphone_bowed` | Vibraphone bars played with a bow: long, glassy tones (VCSL). |
| <a id="sound-harp"></a>`harp` | Harp (VCSL). |
| <a id="sound-marktrees"></a>`marktrees` | Mark tree (bar chimes): a glittering sweep (VCSL). |
| <a id="sound-oceandrum"></a>`oceandrum` | Ocean drum: rolling beads that sound like waves (VCSL). |
| <a id="sound-strumstick"></a>`strumstick` | Strumstick: a small plucked folk string instrument (VCSL). |
| <a id="sound-pipeorgan_quiet"></a>`pipeorgan_quiet` | Pipe organ, quiet stops (VCSL). |
| <a id="sound-bassdrum1"></a>`bassdrum1` | Bass drum, concert (VCSL). |
| <a id="sound-bassdrum2"></a>`bassdrum2` | A second concert bass drum, deeper (VCSL). |
| <a id="sound-hihat"></a>`hihat` | Hi-hat (VCSL). |
| <a id="sound-clap"></a>`clap` | Hand claps (VCSL). |
| <a id="sound-woodblock"></a>`woodblock` | Woodblock: a dry wooden tock (VCSL). |
| <a id="sound-timpani"></a>`timpani` | Timpani: tuned orchestral kettle drum (VCSL). |
| <a id="sound-timpani_roll"></a>`timpani_roll` | Timpani roll: a rumbling swell (VCSL). |
| <a id="sound-gong"></a>`gong` | Gong (VCSL). |
| <a id="sound-framedrum"></a>`framedrum` | Frame drum: a wide hand drum, low and soft (VCSL). |
| <a id="sound-marimba"></a>`marimba` | Marimba: warm wooden bars (VCSL). |
| <a id="sound-fmpiano"></a>`fmpiano` | FM electric piano: a bell-like Rhodes-style keyboard (VCSL). |
| <a id="sound-wineglass"></a>`wineglass` | Wine glass: a rubbed glass ringing one pure tone (VCSL). |
| <a id="sound-tubularbells"></a>`tubularbells` | Tubular bells: church-bell chimes (VCSL). |
| <a id="sound-triangles"></a>`triangles` | Orchestral triangle (VCSL). |
| <a id="sound-tom_rim"></a>`tom_rim` | Orchestral tom struck on the rim: a dry click (VCSL). |
| <a id="sound-tom_mallet"></a>`tom_mallet` | Orchestral tom played with soft mallets (VCSL). |
| <a id="sound-tambourine"></a>`tambourine` | Tambourine (VCSL). |
| <a id="sound-slapstick"></a>`slapstick` | Slapstick: two boards slapped together, a whip crack (VCSL). |
| <a id="sound-sax"></a>`sax` | Saxophone (VCSL). |
| <a id="sound-darbuka"></a>`darbuka` | Darbuka: a goblet hand drum; doum is low, tek and ka high (VCSL). |
| <a id="sound-dantranh"></a>`dantranh` | Đàn tranh: Vietnamese zither, plucked (VCSL). |
| <a id="sound-dantranh_tremolo"></a>`dantranh_tremolo` | Đàn tranh played tremolo, the string picked fast (VCSL). |
| <a id="sound-cajon"></a>`cajon` | Cajón: a box drum you sit on and slap (VCSL). |
| <a id="sound-cabasa"></a>`cabasa` | Cabasa: beads rattled on a metal surface, a shaker (VCSL). |
| <a id="sound-brakedrum"></a>`brakedrum` | Brake drum: a car brake drum struck like a bell, harsh and metallic (VCSL). |
| <a id="sound-belltree"></a>`belltree` | Bell tree: a stack of bells swept in a glittering run (VCSL). |
| <a id="sound-anvil"></a>`anvil` | Anvil: struck steel, a hard ring (VCSL). |

Also available: <a id="sound-ballwhistle"></a>`ballwhistle`, <a id="sound-bongo"></a>`bongo`, <a id="sound-conga"></a>`conga`, <a id="sound-timpani2"></a>`timpani2`, <a id="sound-tom2_mallet"></a>`tom2_mallet`, <a id="sound-tom2_rim"></a>`tom2_rim`, <a id="sound-recorder_alto_stacc"></a>`recorder_alto_stacc`, <a id="sound-recorder_alto_vib"></a>`recorder_alto_vib`, <a id="sound-recorder_alto_sus"></a>`recorder_alto_sus`, <a id="sound-recorder_bass_stacc"></a>`recorder_bass_stacc`, <a id="sound-recorder_bass_vib"></a>`recorder_bass_vib`, <a id="sound-recorder_bass_sus"></a>`recorder_bass_sus`, <a id="sound-recorder_soprano_stacc"></a>`recorder_soprano_stacc`, <a id="sound-recorder_soprano_sus"></a>`recorder_soprano_sus`, <a id="sound-recorder_tenor_stacc"></a>`recorder_tenor_stacc`, <a id="sound-recorder_tenor_vib"></a>`recorder_tenor_vib`, <a id="sound-recorder_tenor_sus"></a>`recorder_tenor_sus`, <a id="sound-pipeorgan_loud_pedal"></a>`pipeorgan_loud_pedal`, <a id="sound-pipeorgan_loud"></a>`pipeorgan_loud`, <a id="sound-pipeorgan_quiet_pedal"></a>`pipeorgan_quiet_pedal`, <a id="sound-organ_4inch"></a>`organ_4inch`, <a id="sound-organ_8inch"></a>`organ_8inch`, <a id="sound-organ_full"></a>`organ_full`, <a id="sound-trainwhistle"></a>`trainwhistle`, <a id="sound-harmonica"></a>`harmonica`, <a id="sound-harmonica_soft"></a>`harmonica_soft`, <a id="sound-harmonica_vib"></a>`harmonica_vib`, <a id="sound-super64"></a>`super64`, <a id="sound-super64_acc"></a>`super64_acc`, <a id="sound-super64_vib"></a>`super64_vib`, <a id="sound-siren"></a>`siren`, <a id="sound-didgeridoo"></a>`didgeridoo`, <a id="sound-saxello"></a>`saxello`, <a id="sound-saxello_stacc"></a>`saxello_stacc`, <a id="sound-saxello_vib"></a>`saxello_vib`, <a id="sound-sax_stacc"></a>`sax_stacc`, <a id="sound-sax_vib"></a>`sax_vib`, <a id="sound-folkharp"></a>`folkharp`, <a id="sound-dantranh_vibrato"></a>`dantranh_vibrato`, <a id="sound-clavisynth"></a>`clavisynth`, <a id="sound-wineglass_slow"></a>`wineglass_slow`, <a id="sound-agogo"></a>`agogo`, <a id="sound-balafon_hard"></a>`balafon_hard`, <a id="sound-balafon_soft"></a>`balafon_soft`, <a id="sound-balafon"></a>`balafon`, <a id="sound-clash"></a>`clash`, <a id="sound-clash2"></a>`clash2`, <a id="sound-clave"></a>`clave`, <a id="sound-cowbell"></a>`cowbell`, <a id="sound-fingercymbal"></a>`fingercymbal`, <a id="sound-flexatone"></a>`flexatone`, <a id="sound-gong2"></a>`gong2`, <a id="sound-guiro"></a>`guiro`, <a id="sound-handbells"></a>`handbells`, <a id="sound-handchimes"></a>`handchimes`, <a id="sound-ratchet"></a>`ratchet`, <a id="sound-sleighbells"></a>`sleighbells`, <a id="sound-slitdrum"></a>`slitdrum`, <a id="sound-sus_cymbal2"></a>`sus_cymbal2`, <a id="sound-tambourine2"></a>`tambourine2`, <a id="sound-tubularbells2"></a>`tubularbells2`, <a id="sound-vibraphone_soft"></a>`vibraphone_soft`, <a id="sound-vibraslap"></a>`vibraslap`, <a id="sound-xylophone_hard_pp"></a>`xylophone_hard_pp`, <a id="sound-xylophone_hard_ff"></a>`xylophone_hard_ff`, <a id="sound-xylophone_medium_ff"></a>`xylophone_medium_ff`, <a id="sound-xylophone_medium_pp"></a>`xylophone_medium_pp`, <a id="sound-xylophone_soft_pp"></a>`xylophone_soft_pp`, <a id="sound-xylophone_soft_ff"></a>`xylophone_soft_ff`.

### Banks, for `.bank("…")`

| Name | What it is |
| --- | --- |
| <a id="bank-808"></a>`808` | Cymal built-in 808 drum kit (MIT). |

<a id="visual-globals"></a>

## Visuals: globals

Names the visual half of a snippet can use on their own, and the fields on `m`, `v` and `s0`…`s3`.

### Program

- <a id="global-time"></a>**`time`**: Seconds of visual time, which runs at `speed`. Read it in a visual argument, e.g. () => time * 0.5.

- <a id="global-speed"></a>**`speed = number | () => number`**: How fast `time` runs (1 is real time). A function is read every frame, so it can follow the music.

  ```js
  speed = () => 0.7 + m.energy
  ```

- <a id="global-stitch"></a>**`stitch(scene(…), scene(…), …)`**: Plays visual scenes one after another. Inside a scene, v.progress, v.elapsed and v.duration describe it.

  ```js
  stitch(scene(osc(10), 8), scene(osc(30).kaleid(4), 8))
  ```

- <a id="global-scene"></a>**`scene(visual, seconds, { fadeIn?, fadeOut? }?)`**: One scene for stitch(): a visual and how many seconds it lasts (4 * m.cycle: four cycles of the music). fadeIn and fadeOut fade it in and out over that many seconds, from and to black, or to a colour with [seconds, [r, g, b]].

  ```js
  stitch(scene(osc(10), 4 * m.cycle, { fadeIn: 2 }), scene(osc(30).kaleid(4), 4 * m.cycle))
  ```

### Images and video

- <a id="global-s0"></a>**`s0.initImage(url)`**: A picture the script brings along (s0 to s3), as in Hydra: give it an image with s0.initImage(url) or a video with s0.initVideo(url), then draw it with src(s0). An image file dropped on the editor becomes such a line.

  ```js
  s0.initImage('https://…/cat.png')
  src(s0).ascii().out()
  ```

- <a id="global-s1"></a>**`s1.initImage(url)`**: A picture the script brings along; see s0.

- <a id="global-s2"></a>**`s2.initImage(url)`**: A picture the script brings along; see s0.

- <a id="global-s3"></a>**`s3.initImage(url)`**: A picture the script brings along; see s0.

- <a id="global-s0.initImage"></a>**`s0.initImage(url)`**: Gives the source an image: its address ('https://…', on a site that lets other sites read it) or the image itself ('data:image/png;base64,…', which the editor shows folded; dropping an image file on the editor writes it). An animated GIF moves, in the script's time. Draw it with src(s0): it keeps its proportions, and the space around it is empty.

  ```js
  s0.initImage('https://…/cat.png')
  src(s0).ascii().out()
  ```

- <a id="global-s0.initVideo"></a>**`s0.initVideo(url)`**: Gives the source a video by its address ('https://…/clip.mp4', on a site that lets other sites read it). It plays on its own, without sound and in a loop, not in step with the song. Draw it with src(s0), like an image.

  ```js
  s0.initVideo('https://…/clip.mp4')
  src(s0, 'cover').out()
  ```

### Music features

- <a id="global-m"></a>**`m.kick, m.bass, …`**: What the music is doing this frame (same as music.*). Read it in a visual argument.

- <a id="global-music"></a>**`music.kick, music.bass, …`**: What the music is doing this frame (m.* for short). Read it in a visual argument.

- <a id="global-m.energy"></a>**`m.energy`**: Overall loudness of the music, 0..1.

- <a id="global-m.bass"></a>**`m.bass`**: Loudness of the low end, 0..1.

- <a id="global-m.kick"></a>**`m.kick`**: Jumps up on each bass drum hit, then fades. Good for pulses.

- <a id="global-m.snare"></a>**`m.snare`**: Jumps up on each snare hit, then fades.

- <a id="global-m.hat"></a>**`m.hat`**: Jumps up on each hi-hat or crash cymbal, then fades.

- <a id="global-m.melody"></a>**`m.melody`**: Loudness of the melody, 0..1.

- <a id="global-m.bpm"></a>**`m.bpm`**: The tempo in beats per minute.

- <a id="global-m.cycle"></a>**`m.cycle`**: How many cycles (bars) of the music have played, counting up continuously.

- <a id="global-m.seconds"></a>**`m.seconds`**: Seconds since the song started.

### Scene timing (inside `stitch`)

- <a id="global-v"></a>**`v.progress, v.elapsed, v.duration`**: The scene that is playing, inside stitch() (same as visual.*).

- <a id="global-visual"></a>**`visual.progress, …`**: The scene that is playing, inside stitch() (v.* for short).

- <a id="global-v.progress"></a>**`v.progress`**: How far through the current scene, from 0 to 1.

- <a id="global-v.elapsed"></a>**`v.elapsed`**: Seconds since the current scene started.

- <a id="global-v.duration"></a>**`v.duration`**: Length of the current scene in seconds.

### Math

- <a id="global-sin"></a>**`sin(x)`**: Sine: swings between -1 and 1 as x grows. sin(time) makes a slow wave.

- <a id="global-cos"></a>**`cos(x)`**: Cosine: like sin(), a quarter turn ahead.

- <a id="global-tan"></a>**`tan(x)`**: Tangent.

- <a id="global-abs"></a>**`abs(x)`**: The value without its sign.

- <a id="global-min"></a>**`min(a, b, …)`**: The smallest of the values: caps a number, e.g. min(1, m.energy * 2).

- <a id="global-max"></a>**`max(a, b, …)`**: The largest of the values: keeps a number above a floor.

- <a id="global-pow"></a>**`pow(x, y)`**: x to the power y.

- <a id="global-sqrt"></a>**`sqrt(x)`**: Square root.

- <a id="global-floor"></a>**`floor(x)`**: Rounds down to a whole number.

- <a id="global-ceil"></a>**`ceil(x)`**: Rounds up to a whole number.

- <a id="global-round"></a>**`round(x)`**: Rounds to the nearest whole number.

- <a id="global-exp"></a>**`exp(x)`**: e to the power x.

- <a id="global-clamp"></a>**`clamp(x, lo, hi)`**: Keeps x between lo and hi.

- <a id="global-PI"></a>**`PI`**: The number π (3.14159…): half a turn, in radians.

<a id="visual-sources"></a>

## Visuals: sources

Called on their own, to start a visual chain, as in `osc(10).kaleid(4).out()`.

### Colour (`Color2D`)

- <a id="source-src"></a>**`src(source?, fit?)`**: The picture so far: the input of this pass, e.g. the previous frame or the stage under the effect. With a source, src(s0), the image or video that source holds, whole and centred; src(s0, 'cover') fills the frame, src(s0, 'stretch') ignores its proportions.

- <a id="source-osc"></a>**`osc(freq, sync, offset)`**: Stripes of red, green and blue sine waves moving across the screen. The classic starting point.

- <a id="source-particles"></a>**`particles(density, size, speedX, speedY, streak, twinkle, seed)`**: Points drifting across the screen: snow, rain, dust or sparks. Count, size, speed and direction.

- <a id="source-shape"></a>**`shape(sides, radius, smoothing)`**: A filled regular polygon in the middle of the screen: 3 sides is a triangle, many sides a circle.

- <a id="source-solid"></a>**`solid(r, g, b, a)`**: A flat colour filling the screen.

- <a id="source-gradient"></a>**`gradient(speed)`**: A smooth colour gradient that drifts over time.

### 2D noise (`SField2D`)

- <a id="source-vnoise"></a>**`vnoise(scale, speed)`**: Value noise: soft, blobby random shapes that drift.

- <a id="source-fbm"></a>**`fbm(octaves, gain, lacunarity, scale, speed, seed)`**: Fractal noise: several layers of noise stacked into clouds, smoke or terrain.

- <a id="source-ridgedFbm"></a>**`ridgedFbm(octaves, gain, lacunarity, scale, speed, seed)`**: Fractal noise with sharp crests: mountain ridges. Same arguments as fbm(); seed picks another range.

- <a id="source-billowFbm"></a>**`billowFbm(octaves, gain, lacunarity, scale, speed, seed)`**: Fractal noise of round bumps: dunes and clouds. Same arguments as fbm().

- <a id="source-erodedFbm"></a>**`erodedFbm(octaves, gain, lacunarity, scale, speed, seed)`**: Fractal noise worn by water: big peaks with smooth valleys between. Same arguments as fbm().

### 2D shapes (`Sdf2D`)

- <a id="source-circleSdf"></a>**`circleSdf(radius)`**: A 2D circle as a distance field. Colour it with .fill(), .stroke() or .shade().

- <a id="source-boxSdf"></a>**`boxSdf(w, h)`**: A 2D rectangle as a distance field.

- <a id="source-roundedBoxSdf"></a>**`roundedBoxSdf(w, h, r)`**: A 2D rectangle with rounded corners, as a distance field.

- <a id="source-polygonSdf"></a>**`polygonSdf(sides, radius)`**: A 2D regular polygon as a distance field.

- <a id="source-starSdf"></a>**`starSdf(points, outerR, innerR)`**: A 2D star as a distance field.

- <a id="source-segmentSdf"></a>**`segmentSdf(x1, y1, x2, y2, width)`**: A 2D line from (x1, y1) to (x2, y2), `width` thick, as a distance field.

- <a id="source-arcSdf"></a>**`arcSdf(radius, sweep, width, angle)`**: Part of a 2D ring: `sweep` from 0 to 1 of the way round, starting at `angle`.

- <a id="source-triangleSdf"></a>**`triangleSdf(size)`**: A 2D equilateral triangle as a distance field.

- <a id="source-ellipseSdf"></a>**`ellipseSdf(w, h)`**: A 2D ellipse, w wide and h tall, as a distance field.

- <a id="source-heartSdf"></a>**`heartSdf(size)`**: A 2D heart as a distance field.

### 3D shapes (`Sdf3D`) *(provisional)*

- <a id="source-sphereSdf"></a>**`sphereSdf(radius, matId)`**: A 3D sphere. Render it with .sphereMarch().

- <a id="source-torusSdf"></a>**`torusSdf(majorR, minorR, matId)`**: A 3D donut shape. Render it with .sphereMarch().

- <a id="source-boxFrameSdf"></a>**`boxFrameSdf(size, thickness, matId)`**: A 3D wireframe cube (only its edges). Render it with .sphereMarch().

- <a id="source-cuboidSdf"></a>**`cuboidSdf(w, h, d, matId)`**: A 3D box with its own width, height and depth.

- <a id="source-octahedronSdf"></a>**`octahedronSdf(size, matId)`**: A 3D octahedron (two pyramids base to base). Render it with .sphereMarch().

- <a id="source-cylinderSdf"></a>**`cylinderSdf(radius, halfHeight, matId)`**: A 3D cylinder. Render it with .sphereMarch().

- <a id="source-planeSdf"></a>**`planeSdf(offsetY, matId)`**: A flat 3D floor. Render it with .sphereMarch().

- <a id="source-capsuleSdf"></a>**`capsuleSdf(halfHeight, radius, matId)`**: A 3D pill: a cylinder with round ends.

- <a id="source-coneSdf"></a>**`coneSdf(halfHeight, radius, topRadius, matId)`**: A 3D cone, or a cut cone when topRadius is above 0.

- <a id="source-ellipsoidSdf"></a>**`ellipsoidSdf(rx, ry, rz, matId)`**: A 3D sphere stretched to radii x, y and z.

- <a id="source-linkSdf"></a>**`linkSdf(halfLength, radius, thickness, matId)`**: A 3D chain link. Turn every other link a quarter round to make a chain.

- <a id="source-hexPrismSdf"></a>**`hexPrismSdf(radius, halfHeight, matId)`**: A 3D hexagonal column.

### 3D noise (`SField3D`) *(provisional)*

- <a id="source-vnoise3"></a>**`vnoise3(scale, speed)`**: 3D value noise: a soft cloudy volume. Shape it with .remap() and render it with .volumeMarch().

- <a id="source-worley3"></a>**`worley3(scale, speed, jitter)`**: 3D cellular noise: bubbles and cells.

- <a id="source-fbm3"></a>**`fbm3(octaves, gain, lacunarity, scale, speed, seed)`**: 3D fractal noise: billowing clouds and smoke.

### Flow fields *(provisional)*

- <a id="source-curl2"></a>**`curl2(scale, speed)`**: A swirling 2D flow field (curl noise), for .warp() to bend coordinates along.

- <a id="source-flow2"></a>**`flow2(scale, speed)`**: A smooth 2D flow field, for .warp() to bend coordinates along.

- <a id="source-curl3"></a>**`curl3(scale, speed)`**: A swirling 3D flow field (curl noise), for .warp() on a 3D field.

- <a id="source-flow3"></a>**`flow3(scale, speed)`**: A smooth 3D flow field, for .warp() on a 3D field.

<a id="visual-methods"></a>

## Visuals: methods

Called on a visual. A chain ends with `.out()`.

### Output

- <a id="visual-out"></a>**`.out()`**: Sends this chain to the stage. With one in the code, the code’s visual replaces the Visual preset.

  ```js
  osc(10).kaleid(4).out()
  ```

### 2D and shared transforms

- <a id="visual-kaleid"></a>**`.kaleid(sides, strength, center)`**: Kaleidoscope: folds the picture into mirrored slices around the centre.

- <a id="visual-tile"></a>**`.tile(cellSize)`**: Repeats the picture (or a 2D shape) in a grid of cells this size.

- <a id="visual-scale"></a>**`.scale(amount, xMult, yMult, offsetX, offsetY)`**: Zooms: above 1 zooms in, below 1 zooms out. On a 3D shape, resizes it.

- <a id="visual-rotate"></a>**`.rotate(angle, speed, center)  or  .rotate(rx, ry, rz)`**: Rotates the picture (angle in radians), and keeps rotating at `speed`. On a 3D shape, rotates it about x, y and z.

- <a id="visual-translate"></a>**`.translate(x, y)  or  .translate(x, y, z)`**: Moves the picture or shape by x and y (and z in 3D).

- <a id="visual-waveWarp"></a>**`.waveWarp(amount, freqX, freqY, speed)`**: Wobbles the picture with sine waves, like heat haze or water.

- <a id="visual-domainWarp"></a>**`.domainWarp(amount, scale, speed)`**: Smears the picture with drifting noise, like ink in water.

### 3D transforms *(provisional)*

- <a id="visual-scrollZ"></a>**`.scrollZ(speed)`**: Flies through the 3D scene along z at `speed`.

- <a id="visual-repeat"></a>**`.repeat(cellSize)`**: Repeats the 3D shape on a grid of cells, endlessly.

- <a id="visual-repeatZ"></a>**`.repeatZ(cellSize)`**: Repeats the 3D shape along z only: a row of copies running away from you.

- <a id="visual-polarRepeat"></a>**`.polarRepeat(count)`**: Copies the 3D shape n times around the y axis, like spokes.

- <a id="visual-mirrorX"></a>**`.mirrorX()`**: Mirrors the 3D shape across x: build one side, get both.

- <a id="visual-mirrorY"></a>**`.mirrorY()`**: Mirrors the 3D shape across y.

- <a id="visual-mirrorZ"></a>**`.mirrorZ()`**: Mirrors the 3D shape across z.

- <a id="visual-twist"></a>**`.twist(amount, axis)`**: Twists the 3D shape about an axis, more the further along it.

- <a id="visual-swirl"></a>**`.swirl(amount)`**: Coils the 3D shape into a vortex around the view axis.

- <a id="visual-waveY"></a>**`.waveY(freq, amp, phase)`**: Moves the 3D shape up and down in a wave.

- <a id="visual-bend"></a>**`.bend(amount)`**: Bends the 3D shape into a curve.

- <a id="visual-scroll"></a>**`.scroll(x, y, z)`**: Drifts the 3D field at a constant speed, e.g. moving fog.

### Colour and post effects

- <a id="visual-hue"></a>**`.hue(amount)`**: Shifts all colours around the colour wheel (1 is a full turn).

- <a id="visual-color"></a>**`.color(r, g, b, a)`**: Multiplies the colours by r, g, b and a: tints or darkens the picture.

- <a id="visual-palette"></a>**`.palette(a, b, c, d, amount)  or  .palette(a, b, c, d)`**: Recolours the picture with a cosine colour palette (a, b, c, d).

- <a id="visual-gradientMap"></a>**`.gradientMap(lo, mid, hi, amount)`**: Maps brightness onto three colours: shadows, mid-tones and highlights.

- <a id="visual-scanlines"></a>**`.scanlines(amount, density, speed)`**: Faint moving horizontal lines, like an old CRT screen.

- <a id="visual-filmGrain"></a>**`.filmGrain(amount, speed)`**: Moving film grain over the picture.

- <a id="visual-acesTonemap"></a>**`.acesTonemap(exposure)`**: Filmic tone mapping: rolls off bright colours softly instead of clipping them.

- <a id="visual-chromaShift"></a>**`.chromaShift(amount, center)`**: Splits red, green and blue apart from the centre outwards, like a cheap lens.

- <a id="visual-pixelOutline"></a>**`.pixelOutline(pixelSize, outlineColor)`**: Pixelates the picture into blocks and outlines them, for a pixel-art look.

- <a id="visual-celShade"></a>**`.celShade(bands, edge, edgeWidth, edgeColor)`**: Cartoon shading: flat brightness bands with dark outlines.

- <a id="visual-ascii"></a>**`.ascii(cell, threshold, lineWidth, ink, paper, tone, aspect, stability, font)`**: Redraws the picture as line-art ASCII, Japanese AA style: characters follow the outlines, dots fill the dark areas. `cell` is the character height; `font: true` types it in a real font.

- <a id="visual-bloom"></a>**`.bloom(threshold, intensity, radius)`**: Glow around the bright parts of the picture.

- <a id="visual-feedback"></a>**`.feedback(decay, zoom, hueShift)`**: Mixes in the previous frame, slightly zoomed and hue-shifted, for trails and tunnels.

- <a id="visual-heartbeat"></a>**`.heartbeat(pulseAmp, rate, gain, lift)`**: Pulses the brightness at a steady rate, like a heartbeat.

### 2D field and normal shading

- <a id="visual-contour"></a>**`.contour(bands, width, ink, paper, offset)`**: Draws a field as contour lines, like the height lines of a map or an engraving.

- <a id="visual-terrace"></a>**`.terrace(steps, smoothness)`**: Steps a field into flat levels: terraces and mesas.

- <a id="visual-heightmapNormal"></a>**`.heightmapNormal(eps, strength)`**: Treats the picture as a height map and turns it into surface directions, for lighting.

- <a id="visual-normalColor"></a>**`.normalColor(swizzle)`**: Shows surface directions as colours.

- <a id="visual-lambert"></a>**`.lambert(lightDir, tint)`**: Lights a surface from `lightDir`, matte and soft.

### 2D shape rendering

- <a id="visual-shade"></a>**`.shade(fill, stroke, strokeWidth, glow, smoothing)`**: Colours a 2D distance field: fill, outline and glow in one call.

- <a id="visual-fill"></a>**`.fill(color, smoothing)`**: Fills the inside of a 2D distance field with a colour.

- <a id="visual-stroke"></a>**`.stroke(width, color, smoothing)`**: Draws the outline of a 2D distance field.

### Shape modifiers

- <a id="visual-onion"></a>**`.onion(thickness)`**: Turns a shape into its outline, `thickness` wide: a circle becomes a ring, a sphere a shell.

- <a id="visual-round"></a>**`.round(radius)`**: Rounds a shape’s edges and corners by `radius`.

### 3D volume and field modifiers *(provisional)*

- <a id="visual-remap"></a>**`.remap(lo, hi)`**: Keeps the part of the field between lo and hi, stretched to 0..1: sharpens clouds into shapes.

- <a id="visual-colorize"></a>**`.colorize(lo, hi)`**: Colours a 3D field from the `lo` colour to the `hi` colour.

### 3D renderers *(provisional)*

- <a id="visual-sphereMarch"></a>**`.sphereMarch(maxSteps, maxDist, eps, fog, acidFreq, skyColor, stepScale, paletteA, paletteB, paletteC, paletteD, paletteGain, lightPos, lightColor, material0, material1, material2, ambient, depthShade, translucency, emissive, shininess, texture)`**: Renders a 3D shape to the screen (ray marching), with fog, colours and a light.

- <a id="visual-march"></a>**`.march(maxSteps, maxDist, eps, fog, acidFreq, skyColor, stepScale, paletteA, paletteB, paletteC, paletteD, paletteGain, lightPos, lightColor, material0, material1, material2, ambient, depthShade, translucency, emissive, shininess, texture)`**: Short for .sphereMarch().

- <a id="visual-heightMarch"></a>**`.heightMarch(maxSteps, maxDist, stepScale, speed, altitude, fog, heightScale, bobAmp, bobRate, skySpeed, paletteA, paletteB, paletteC, paletteD, paletteGain, groundColor, lightColor, rim, yaw, pitch, waterLevel, waterColor, snowLine, snowColor, rockSlope, rockColor, skyPalette, skyTop, skyHorizon, ambient, detailAmount, detailScale, sunElevation, sunAzimuth)`**: Renders a 2D noise field as 3D terrain and flies a camera over it.

- <a id="visual-volumeMarch"></a>**`.volumeMarch(steps, lightSteps, density, bounds, cameraDist, orbit, ambient, lightDir, albedo, skyColor)`**: Renders a 3D field as a cloudy volume, lit from `lightDir`.

### Blending

- <a id="visual-blend"></a>**`.blend(other, amount)`**: Mixes another visual over this one by `amount` (0 is this, 1 is the other).

- <a id="visual-add"></a>**`.add(other, amount)`**: Adds another visual on top, brightening where both are bright.

- <a id="visual-mask"></a>**`.mask(other)  or  .mask(shape, softness)`**: Shows this visual only where the other one is bright (or, in 3D, inside a shape).

- <a id="visual-tintedEcho"></a>**`.tintedEcho(echo, amount, tint)`**: Layers a tinted echo of another visual over this one.

- <a id="visual-modulateRotate"></a>**`.modulateRotate(other, multiple, offset)`**: Rotates this picture by the brightness of another visual.

### Shape booleans

- <a id="visual-union"></a>**`.union(other)`**: Joins two shapes into one.

- <a id="visual-subtract"></a>**`.subtract(other)`**: Cuts the other shape out of this one.

- <a id="visual-intersect"></a>**`.intersect(other)`**: Keeps only where two shapes overlap.

- <a id="visual-smoothUnion"></a>**`.smoothUnion(other, k)`**: Joins two shapes with a soft, melted seam (k sets how soft).

- <a id="visual-smoothSubtract"></a>**`.smoothSubtract(other, k)`**: Carves the other shape out of this one with a soft seam (k sets how soft).

- <a id="visual-smoothIntersect"></a>**`.smoothIntersect(other, k)`**: Keeps where two shapes overlap, with a soft seam (k sets how soft).

### 3D surface warping *(provisional)*

- <a id="visual-displace"></a>**`.displace(field, amount)`**: Bumps the surface of a 3D shape by another field.

- <a id="visual-texture"></a>**`.texture(field, amount)`**: Paints a field onto a 3D shape: it turns with the shape. Bright adds frost, dark makes it clearer.

- <a id="visual-warp"></a>**`.warp(field, amount)`**: Bends the coordinates along a flow field (curl2(), flow2()…).
