import { Facet, type EditorState } from '@codemirror/state';
import type { PatternVocabulary } from '@cymal/audio';
import { BANKS, bankEntry, MINI, MUSIC_FUNCTIONS, MUSIC_METHODS, MUSIC_MORE_SOUNDS, MUSIC_SOUNDS, type DocEntry } from './musicDocs';

/**
 * Which music names the editor completes and explains. By default, everything musicDocs documents; an app narrows
 * it to what its pattern runtime implements, and adds docs for names of its own.
 */

/** Docs for names the documented set lacks: an app's own functions, methods, sounds and banks. */
export interface ExtraDocs {
  functions?: Record<string, DocEntry>;
  methods?: Record<string, DocEntry>;
  sounds?: Record<string, DocEntry>;
  banks?: Record<string, DocEntry>;
}

export interface PatternDocsOptions {
  /**
   * The names the pattern runtime implements. Documented functions and methods it lacks are left out of
   * completion and tooltips, so the editor never offers code that fails. Omit to keep every documented name.
   */
  vocabulary?: PatternVocabulary;
  /** Docs for names the runtime adds; always shown. */
  extraDocs?: ExtraDocs;
  /**
   * Default drum-machine bank names offered inside `.bank("…")`. Defaults to `BANKS` (`tidal-drum-machines`);
   * pass `[]` when that sample map is not loaded.
   */
  banks?: readonly string[];
  /**
   * Allowlist of sound names offered inside `s("…")` / `.s("…")` (plus `extraDocs.sounds`). Omit to keep every
   * documented sound (`MUSIC_SOUNDS` + `MUSIC_MORE_SOUNDS`).
   */
  sounds?: readonly string[];
  /**
   * The sounds a bank has, for `s("…")` strings in a chain played on it (`null`: no `.bank(…)`): completion
   * offers these names there, and tooltips explain them. `undefined` (the default): the usual sound names.
   */
  soundsInBank?: (bank: string | null) => Record<string, DocEntry> | undefined;
}

/** The docs the editor works from, resolved from `PatternDocsOptions`. */
export interface PatternDocs {
  readonly functions: Record<string, DocEntry>;
  readonly methods: Record<string, DocEntry>;
  /** Mini-notation symbols explained inside pattern strings (`~`, `*`, `(`, `{`, `|`…). */
  readonly miniNotation: Record<string, DocEntry>;
  /** Sounds with a description. */
  readonly sounds: Record<string, DocEntry>;
  /** Sounds completion offers without a description. */
  readonly moreSounds: readonly string[];
  readonly banks: readonly string[];
  /** The app's own banks' docs, shown beside them in completion. */
  readonly bankDocs: Record<string, DocEntry>;
  bankEntry(name: string): DocEntry | null;
  /** The sounds `bank` has, when the app names them; otherwise `undefined` (the usual sound names). */
  soundsInBank(bank: string | null): Record<string, DocEntry> | undefined;
}

function only(entries: Record<string, DocEntry>, names: readonly string[] | undefined): Record<string, DocEntry> {
  if (!names) return entries;
  const known = new Set(names);
  return Object.fromEntries(Object.entries(entries).filter(([name]) => known.has(name)));
}

export function resolveDocs({
  vocabulary,
  extraDocs = {},
  banks = BANKS,
  sounds,
  soundsInBank,
}: PatternDocsOptions = {}): PatternDocs {
  const extraBanks = extraDocs.banks ?? {};
  const extraSounds = extraDocs.sounds ?? {};
  const baseSounds = sounds ? only(MUSIC_SOUNDS, sounds) : MUSIC_SOUNDS;
  const moreSounds = sounds
    ? [...new Set(sounds)].filter((name) => !(name in baseSounds) && !(name in extraSounds))
    : MUSIC_MORE_SOUNDS;
  return {
    functions: { ...only(MUSIC_FUNCTIONS, vocabulary?.functions), ...extraDocs.functions },
    methods: { ...only(MUSIC_METHODS, vocabulary?.methods), ...extraDocs.methods },
    miniNotation: only(MINI, vocabulary?.miniNotation),
    sounds: { ...baseSounds, ...extraSounds },
    moreSounds,
    // the app's own first
    banks: [...Object.keys(extraBanks), ...banks.filter((name) => !(name in extraBanks))],
    bankDocs: extraBanks,
    bankEntry: (name) => extraBanks[name] ?? bankEntry(name),
    soundsInBank: soundsInBank ?? (() => undefined),
  };
}

const FULL_DOCS = resolveDocs();

/** The docs of an editor; `patternEditor` sets them, and a state without them gets every documented name. */
export const patternDocs = Facet.define<PatternDocs, PatternDocs>({
  combine: (values) => values[0] ?? FULL_DOCS,
});

export function docsOf(state: EditorState): PatternDocs {
  return state.facet(patternDocs);
}
