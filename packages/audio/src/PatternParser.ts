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
import type { AudioBusKind } from './AudioEngine';

miniAllStrings();

export type BusKind = AudioBusKind;

export interface EvaluatedPattern {
  pattern: StrudelPattern;
  cps?: number;
}

export type EvaluatedStrudel = EvaluatedPattern;

export function noteToMidi(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return 60;
  return Note.midi(raw.trim()) ?? 60;
}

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

// Register `.voicing()` and `.scale()` on Strudel Pattern backed by MIT `tonal`
let theoryRegistered = false;
function ensureTheoryControls(): void {
  if (theoryRegistered) return;
  theoryRegistered = true;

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
}

ensureTheoryControls();

/**
 * Rewrites Strudel REPL multi-track `$:` / `$name:` blocks into `stack(...)` so
 * exported REPL snippets execute verbatim without a custom JS transpiler.
 */
function transpileDollarTracks(source: string): string {
  const markerRe = /(?:^|\n)[ \t]*\$[a-zA-Z0-9_]*[ \t]*:/g;
  const matches = [...source.matchAll(markerRe)];
  if (matches.length === 0) return source;

  const preamble = source.slice(0, matches[0].index ?? 0).trim();
  const tracks: string[] = [];
  for (let i = 0; i < matches.length; i++) {
    const start = (matches[i].index ?? 0) + matches[i][0].length;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? source.length) : source.length;
    const body = source.slice(start, end).trim().replace(/;+\s*$/, '');
    if (body) tracks.push(body);
  }
  if (tracks.length === 0) return source;
  const stacked = tracks.length === 1 ? tracks[0] : `stack(\n${tracks.join(',\n')}\n)`;
  return preamble ? `${preamble}\nreturn (\n${stacked}\n);` : stacked;
}

/**
 * Evaluates a Strudel JS pattern string (supporting single expressions, `$:` / `$name:`
 * multi-track REPL syntax, `setcps`/`setcpm`, `chord().voicing()`, `.scale()`, and
 * continuous signals like `sine.range(...)`).
 */
let lastEvaluated: { code: string; result: EvaluatedPattern } | null = null;

/**
 * `evaluatePattern` for the code the engine is currently playing: evaluating a full song takes ~100 ms,
 * so `play()` and `updateCode()` share one evaluation per distinct code string.
 */
export function evaluatePatternMemo(code: string): EvaluatedPattern {
  if (lastEvaluated && lastEvaluated.code === code) return lastEvaluated.result;
  const result = evaluatePattern(code);
  lastEvaluated = { code, result };
  return result;
}

export function evaluatePattern(code: string): EvaluatedPattern {
  ensureTheoryControls();
  const trimmed = code.trim();
  if (!trimmed) return { pattern: silence };

  let capturedCps: number | undefined;
  const setcps = (v: number) => {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) capturedCps = v;
  };
  const setcpm = (cpm: number) => setcps(cpm / 60);

  // Strip leading setcps()/setcpm() calls so the following pattern expression can be returned directly
  const stripped = trimmed
    .replace(/^(?:\s*(?:\/\/[^\n]*\n|setcp[sm]\([^)]*\);?\s*))+/m, (prefix) => {
      for (const m of prefix.matchAll(/setcps\(([^)]+)\)/g)) {
        try {
          const val = Function(`"use strict"; return (${m[1]});`)();
          setcps(Number(val));
        } catch {
          // ignore malformed match
        }
      }
      for (const m of prefix.matchAll(/setcpm\(([^)]+)\)/g)) {
        try {
          const val = Function(`"use strict"; return (${m[1]});`)();
          setcpm(Number(val));
        } catch {
          // ignore
        }
      }
      return '';
    })
    .trim();

  const argNames = [
    'note', 'chord', 's', 'sound', 'n', 'stack', 'cat', 'fastcat', 'slowcat', 'arrange', 'silence', 'pure',
    'sine', 'cosine', 'saw', 'tri', 'isaw', 'rand', 'perlin', 'setcps', 'setcpm',
  ];
  const argValues = [
    note, chord, s, s, n, stack, cat, fastcat, slowcat, arrange, silence, pure,
    sine, cosine, saw, tri, isaw, rand, perlin, setcps, setcpm,
  ];

  const exprSource = transpileDollarTracks(stripped || trimmed);
  let fn: (...args: unknown[]) => unknown;
  try {
    fn = new Function(...argNames, `"use strict";\nreturn (\n${exprSource}\n);`) as (...args: unknown[]) => unknown;
  } catch {
    fn = new Function(...argNames, `"use strict";\n${exprSource}`) as (...args: unknown[]) => unknown;
  }

  const result = fn(...argValues) as StrudelPattern | undefined;
  if (!result || typeof result.queryArc !== 'function') {
    throw new Error('Pattern code must return a Strudel Pattern (e.g. stack(note(...).s("triangle"), s("bd ~ bd ~"))).');
  }
  return { pattern: result, cps: capturedCps };
}

export const evaluateStrudelPattern = evaluatePattern;

export function classifyBus(voice: string, midi?: number, hasChord = false): BusKind {
  const v = voice.toLowerCase();
  if (v === 'bd' || v === 'sbd' || v === 'rim' || v === 'sd' || v === 'cp' || v === 'hh' || v === 'oh' || v === 'crash' || v === 'cr') {
    return 'drums';
  }
  if (v === 'bass' || v === 'warmbass' || v === 'vaporbass' || v === 'enginebass' || v === 'metalbass') return 'bass';
  if (hasChord || v === 'pad' || v === 'darkpad' || v === 'junopad' || v === 'tremgtr' || v === 'strings') {
    return 'chord';
  }
  if (
    v === 'arp' ||
    v === 'melody' ||
    v === 'vocal' ||
    v === 'slushbell' ||
    v === 'chilllead' ||
    v === 'dxlead' ||
    v === 'darkarp' ||
    v === 'bmlead' ||
    v === 'fm' ||
    v === 'sine'
  ) {
    return 'lead';
  }
  // Heuristic when standard waveforms ('sawtooth', 'triangle', 'piano') are used across registers
  if (typeof midi === 'number') {
    if (midi <= 52) return 'bass';
    if (midi >= 70) return 'lead';
  }
  return 'chord';
}
