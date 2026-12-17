/// <reference path="./strudel.d.ts" />
import {
  arrange,
  cat,
  chord,
  cosine,
  fastcat,
  isaw,
  n,
  note,
  perlin,
  pure,
  rand,
  register,
  s,
  saw,
  silence,
  sine,
  slowcat,
  stack,
  tri,
  type StrudelPattern,
} from '@strudel/core';
import { miniAllStrings } from '@strudel/mini';
import { Chord, Interval, Note, Scale } from 'tonal';
import { noteToMidi, type PatternVocabulary } from '@cymal/audio';
import { runSnippet, type FxProgram } from '@cymal/fxlang';

export interface EvaluatedPattern {
  pattern: StrudelPattern;
  cps?: number;
}

/** A snippet holding music and visuals: the pattern, its tempo, and the visual chain (`.out()`), if any. */
export interface EvaluatedSnippet extends EvaluatedPattern {
  visual: FxProgram | null;
}

export type EvaluatedStrudel = EvaluatedPattern;

/**
 * Expand a chord symbol into MIDI notes via `tonal` (MIT), supporting `.octave()`,
 * `.dict('ireal' | 'triads' | 'lefthand' | 'guidetones')`,
 * `.anchor()` (default C5 = MIDI 72, or A4 for lefthand/guidetones),
 * `.mode('below' | 'above' | 'duck' | 'root' | 'root:g2')`, and `.offset()` inversions.
 */
function voiceChord(
  symbol: string,
  opts: { octave?: number; anchor?: unknown; offset?: number; mode?: string; dict?: string } = {},
): number[] {
  const info = Chord.get(symbol.trim());
  const rawIntervals = info.intervals.length > 0 ? info.intervals : ['1P', '3M', '5P'];
  let semitones = rawIntervals.map((iv) => Interval.semitones(iv) ?? 0);
  const rootChroma = Note.chroma(info.tonic || symbol.trim()[0] || 'C') ?? 0;

  const dict = (opts.dict ?? 'default').trim().toLowerCase();

  // Apply standard harmony voicing templates per dictionary
  if (dict === 'guidetones') {
    // Jazz 2-note guide-tone shell: 3rd + 7th (or 3rd + 5th for plain triads)
    const third = semitones.find((s) => s === 3 || s === 4 || s === 2 || s === 5);
    const seventh = semitones.find((s) => s === 9 || s === 10 || s === 11);
    const fifth = semitones.find((s) => s === 6 || s === 7 || s === 8);
    const shell: number[] = [];
    if (third !== undefined) shell.push(third);
    const guide2 = seventh ?? fifth;
    if (guide2 !== undefined) shell.push(guide2);
    if (shell.length > 0) semitones = shell;
  } else if (dict === 'lefthand') {
    // Classic Bill Evans rootless left-hand voicing for 7th+ chords: 3 - 5 - 7 - 9
    const hasSeventh = semitones.some((s) => s === 9 || s === 10 || s === 11);
    if (hasSeventh) {
      const withoutRoot = semitones.filter((s) => s !== 0);
      const hasNinth = withoutRoot.some((s) => s === 13 || s === 14 || s === 15);
      if (!hasNinth) withoutRoot.push(14); // natural 9th
      semitones = withoutRoot;
    }
  }

  // Strudel allows shorthand `.mode("root:g2")` / `.mode("below:c5")`
  const defaultMode = dict === 'guidetones' ? 'above' : 'below';
  const [rawMode, modeAnchor] = (opts.mode ?? defaultMode).split(':');
  const mode = rawMode.trim().toLowerCase() || defaultMode;
  const resolvedAnchor = modeAnchor ? modeAnchor.trim() : opts.anchor;

  let notes: number[];
  if (opts.octave !== undefined) {
    const root = (opts.octave + 1) * 12 + rootChroma;
    notes = semitones.map((iv) => root + iv);
  } else if (mode === 'root') {
    // Root-position chord whose lowest root note is >= anchor (default C3 = MIDI 48 if unspecified)
    const anchorMidi = resolvedAnchor !== undefined ? noteToMidi(resolvedAnchor) : 48;
    let root = Math.floor(anchorMidi / 12) * 12 + rootChroma;
    while (root < anchorMidi) root += 12;
    notes = semitones.map((iv) => root + iv);
  } else {
    // Default anchor: A4 (69) for jazz lefthand/guidetones, C5 (72) for default/ireal/triads
    const defaultAnchorMidi = dict === 'lefthand' || dict === 'guidetones' ? 69 : 72;
    const anchorMidi = resolvedAnchor !== undefined ? noteToMidi(resolvedAnchor) : defaultAnchorMidi;
    const above = mode === 'above';
    const duck = mode === 'duck';
    const lo = above ? anchorMidi : anchorMidi - 12;
    const hi = above ? anchorMidi + 12 : duck ? anchorMidi - 1 : anchorMidi;
    const baseRoot = 60 + rootChroma;
    const upper = semitones
      .map((iv) => {
        let midi = baseRoot + iv;
        while (midi > hi) midi -= 12;
        while (midi < lo) midi += 12;
        return midi;
      })
      .sort((a, b) => a - b);

    // For default/ireal in `below` mode, add lower-octave root/fifth support (two-hand piano shell)
    const addBassShell = !above && !duck && (dict === 'default' || dict === 'ireal' || dict === 'ireal-ext');
    if (addBassShell && semitones.length >= 3) {
      const set = new Set<number>(upper);
      const upperRoot = upper.find((m) => ((m % 12) + 12) % 12 === rootChroma) ?? upper[0];
      const lowerRoot = upperRoot - 12;
      set.add(lowerRoot);
      // If root sits on the lower boundary (`lo`), also double it at `hi` (e.g. C4..C5)
      if (upperRoot === lo && upperRoot + 12 <= hi) set.add(upperRoot + 12);
      // Add lower-octave 5th (or 3rd if 5th is below lowerRoot) for a lush 4–5 note piano voicing
      const fifthSemi = semitones.find((s) => s === 7 || s === 6 || s === 8) ?? 7;
      const fifthChroma = (rootChroma + fifthSemi) % 12;
      const upperFifth = upper.find((m) => ((m % 12) + 12) % 12 === fifthChroma);
      if (upperFifth !== undefined && upperFifth - 12 > lowerRoot) {
        set.add(upperFifth - 12);
      } else if (semitones.length === 3) {
        const thirdChroma = (rootChroma + (semitones[1] ?? 4)) % 12;
        const upperThird = upper.find((m) => ((m % 12) + 12) % 12 === thirdChroma);
        if (upperThird !== undefined && upperThird - 12 > lowerRoot) set.add(upperThird - 12);
      }
      notes = [...set].sort((a, b) => a - b);
    } else {
      notes = upper;
    }
  }

  // Apply `.offset(n)` chord inversion / register rotation
  const offset = typeof opts.offset === 'number' && Number.isFinite(opts.offset) ? Math.round(opts.offset) : 0;
  if (offset !== 0 && notes.length > 0) {
    const rotated = [...notes];
    const steps = Math.abs(offset);
    for (let i = 0; i < steps; i++) {
      if (offset > 0) {
        const low = rotated.shift()!;
        rotated.push(low + 12);
      } else {
        const high = rotated.pop()!;
        rotated.unshift(high - 12);
      }
    }
    notes = rotated;
  }

  return notes;
}

function parseScaleSpec(specRaw: unknown): { rootMidi: number; semitones: number[] } {
  const spec = Array.isArray(specRaw)
    ? specRaw.map(String).join(':')
    : typeof specRaw === 'string'
      ? specRaw
      : String(specRaw ?? 'C4:major');
  const parts = spec.trim().split(/[:\s]+/).filter(Boolean);
  const rawRoot = parts[0] ?? 'C4';
  const rootWithOct = /\d$/.test(rawRoot) ? rawRoot : `${rawRoot}4`;
  const rootMidi = Note.midi(rootWithOct) ?? 60;
  const modeName = parts.slice(1).join(' ') || 'major';
  const sc = Scale.get(`${Note.pitchClass(rootWithOct) || 'C'} ${modeName}`);
  const intervals = sc.intervals.length > 0 ? sc.intervals : Scale.get('C major').intervals;
  return {
    rootMidi,
    semitones: intervals.map((iv) => Interval.semitones(iv) ?? 0),
  };
}

// Strudel keeps its string parser and pattern methods in global state. Set them up on the first
// `evaluateSnippet()` call, the only place patterns are built, so importing this module does nothing.
// Parses every string argument as mini-notation, and registers `.voicing()` and `.scale()` on
// Strudel Pattern backed by MIT `tonal`.
let strudelReady = false;
function ensureStrudelSetup(): void {
  if (strudelReady) return;
  strudelReady = true;

  miniAllStrings();

  register(
    'voicing',
    (pat: StrudelPattern) => {
      // Must use outerBind so each chord event keeps its own `whole` span (innerBind replaces
      // `whole` with pure()'s [0, 1], breaking `hap.hasOnset()` for every chord after t=0).
      const expand = (val: Record<string, unknown>) => {
        const rawChord = typeof val?.chord === 'string' ? val.chord : typeof val?.note === 'string' ? val.note : null;
        if (!rawChord) return pure(val);
        const notes = voiceChord(rawChord, {
          octave: typeof val.octave === 'number' && Number.isFinite(val.octave) ? val.octave : undefined,
          anchor: val.anchor,
          offset: typeof val.offset === 'number' ? val.offset : undefined,
          mode: typeof val.mode === 'string' ? val.mode : undefined,
          dict:
            typeof val.dictionary === 'string'
              ? val.dictionary
              : typeof val.dict === 'string'
                ? val.dict
                : undefined,
        });
        // When `n` is specified (e.g. `n("0 1 2 3").chord("Am").voicing()`), pick a single chord tone
        // with multi-octave wrapping and consume `n` so it doesn't shift sample-bank indices.
        const rawN = val.n;
        const parsedN =
          typeof rawN === 'number'
            ? rawN
            : typeof rawN === 'string' && /^-?\d+(\.\d+)?$/.test(rawN.trim())
              ? Number(rawN)
              : NaN;
        if (Number.isFinite(parsedN) && notes.length > 0) {
          const deg = Math.round(parsedN);
          const octShift = Math.floor(deg / notes.length);
          const idx = ((deg % notes.length) + notes.length) % notes.length;
          const rest = { ...val };
          delete rest.n;
          return pure({ ...rest, note: notes[idx] + octShift * 12 });
        }
        return stack(...notes.map((midi) => pure({ ...val, note: midi })));
      };
      if (pat?.outerBind) return pat.outerBind(expand);
      if (pat?.innerBind) return pat.innerBind(expand);
      return pat;
    },
    false,
  );

  register(
    'scale',
    (specRaw: unknown, pat: StrudelPattern) => {
      if (!pat?.fmap) return pat;
      const { rootMidi, semitones } = parseScaleSpec(specRaw);
      const len = semitones.length;
      return pat.fmap((val: Record<string, unknown>) => {
        if (!val || typeof val !== 'object') return val;
        const raw = val.note ?? val.n;
        const num =
          typeof raw === 'number'
            ? raw
            : typeof raw === 'string' && /^-?\d+(\.\d+)?$/.test(raw.trim())
              ? Number(raw)
              : NaN;
        if (!Number.isFinite(num)) return val;
        const deg = Math.round(num);
        const octShift = Math.floor(deg / len);
        const idx = ((deg % len) + len) % len;
        return { ...val, note: rootMidi + octShift * 12 + semitones[idx] };
      });
    },
    true,
  );

  // `.transpose(amount)`, as @strudel/tonal has it (which this evaluator doesn't load): moves each note by a
  // number of semitones or an interval ("3M", "-2m"). A numeric note gets the semitones added; a note name stays
  // a name, spelled by the interval. Anything else passes through.
  register(
    'transpose',
    (amount: unknown, pat: StrudelPattern) => {
      if (!pat?.fmap) return pat;
      const numeric = typeof amount === 'number' || (typeof amount === 'string' && !Number.isNaN(Number(amount)));
      return pat.fmap((val: unknown) => {
        const isObject = typeof val === 'object' && val !== null;
        const note = isObject ? ((val as Record<string, unknown>).note ?? val) : val;
        let next: unknown;
        if (typeof note === 'number') {
          next = note + (typeof amount === 'number' ? amount : (Interval.semitones(String(amount)) ?? 0));
        } else if (typeof note === 'string' && !Note.get(note).empty) {
          next = Note.transpose(note, numeric ? Interval.fromSemitones(Number(amount)) : String(amount));
        } else {
          return val;
        }
        return isObject ? { ...(val as Record<string, unknown>), note: next } : next;
      });
    },
    true,
  );
}


let lastSnippet: { code: string; result: EvaluatedSnippet } | { code: string; error: unknown } | null = null;

/**
 * `evaluateSnippet` with a one-entry cache on the code string. Evaluating a full song takes ~100 ms,
 * and the engine (`play()`, `updateCode()`, offline rendering) and the app's visual all evaluate the
 * same code, so they share one evaluation. A failure is cached too and thrown again.
 *
 * Sharing also means top-level randomness (`Math.random()` outside a pattern) is drawn once per code
 * string, so the music and the visual see the same values.
 */
export function evaluateSnippetMemo(code: string): EvaluatedSnippet {
  if (lastSnippet?.code !== code) {
    try {
      lastSnippet = { code, result: evaluateSnippet(code) };
    } catch (error) {
      lastSnippet = { code, error };
    }
  }
  if ('error' in lastSnippet) throw lastSnippet.error;
  return lastSnippet.result;
}

/** `evaluatePattern` sharing `evaluateSnippetMemo`'s cache. */
export function evaluatePatternMemo(code: string): EvaluatedPattern {
  const { pattern, cps } = evaluateSnippetMemo(code);
  return { pattern, cps };
}

/**
 * Evaluates a snippet: Strudel code, optionally with fxlang visuals in the same JavaScript scope
 * (see `runSnippet` in `@cymal/fxlang`). `setcps` / `setcpm` set the tempo, `$:` / `$name:`
 * blocks are stacked as tracks, and otherwise the last top-level statement whose
 * value is a pattern is the pattern. A snippet without music plays silence.
 */
export function evaluateSnippet(code: string): EvaluatedSnippet {
  ensureStrudelSetup();
  if (!code.trim()) return { pattern: silence, visual: null };

  let capturedCps: number | undefined;
  const setcps = (v: number) => {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) capturedCps = v;
  };
  const setcpm = (cpm: number) => setcps(cpm / 60);
  const names = SNIPPET_FUNCTIONS;
  const values = [
    note, chord, s, s, n, stack, cat, fastcat, slowcat, arrange, silence, pure,
    sine, cosine, saw, tri, isaw, rand, perlin, setcps, setcpm,
  ];
  const isMusic = (v: unknown) => Boolean(v) && typeof (v as StrudelPattern).queryArc === 'function';
  const { music, visual } = runSnippet(code, { music: { names, values, isMusic } });
  const tracks = music as StrudelPattern[];
  // Visuals alone are fine (silence); code that makes neither a pattern nor a visual is a mistake.
  if (tracks.length === 0 && !visual) {
    throw new Error('Pattern code must return a Strudel Pattern (e.g. stack(note(...).s("triangle"), s("bd ~ bd ~"))).');
  }
  const pattern = tracks.length === 0 ? silence : tracks.length === 1 ? tracks[0] : stack(...tracks);
  if (!pattern || typeof pattern.queryArc !== 'function') {
    throw new Error('Pattern code must return a Strudel Pattern (e.g. stack(note(...).s("triangle"), s("bd ~ bd ~"))).');
  }
  return { pattern, cps: capturedCps, visual };
}

/** Names a snippet can use on their own, in the order `evaluateSnippet` passes their values. */
const SNIPPET_FUNCTIONS = [
  'note', 'chord', 's', 'sound', 'n', 'stack', 'cat', 'fastcat', 'slowcat', 'arrange', 'silence', 'pure',
  'sine', 'cosine', 'saw', 'tri', 'isaw', 'rand', 'perlin', 'setcps', 'setcpm',
] as const;

let vocabulary: PatternVocabulary | undefined;
/**
 * The names a snippet can use: the functions in its scope, and every method on a Strudel pattern once setup has
 * registered its own (`.voicing`, `.scale`), the operators Strudel defines as getters (`.add`) included. The methods include some Strudel uses internally (`queryArc`…);
 * an editor only shows the ones it documents.
 */
const STRUDEL_MINI_SYMBOLS: readonly string[] = [
  '~', '-', '*', '/', '[', ']', '<', '>', '{', '}', ',', '@', '!', '?', ':', '(', ')', '|', '%', '_', '.',
];

export function strudelVocabulary(): PatternVocabulary {
  if (vocabulary) return vocabulary;
  ensureStrudelSetup();
  const methods = new Set<string>();
  for (let p: object | null = Object.getPrototypeOf(silence); p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
    for (const name of Object.getOwnPropertyNames(p)) {
      const d = Object.getOwnPropertyDescriptor(p, name);
      // getters too: Strudel's operators (add, sub, mul…) are, so that `.add.squeeze(…)` reads
      if (name !== 'constructor' && (typeof d?.value === 'function' || d?.get)) methods.add(name);
    }
  }
  vocabulary = {
    functions: [...SNIPPET_FUNCTIONS],
    methods: [...methods].sort(),
    miniNotation: STRUDEL_MINI_SYMBOLS,
  };
  return vocabulary;
}

/** The music half of `evaluateSnippet`: pattern and tempo. */
export function evaluatePattern(code: string): EvaluatedPattern {
  const { pattern, cps } = evaluateSnippet(code);
  return { pattern, cps };
}

export const evaluateStrudelPattern = evaluatePattern;

