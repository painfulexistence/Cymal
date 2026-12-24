import { Facet, type EditorState } from '@codemirror/state';
import type { PatternVocabulary } from '@cymal/audio';
import { FX_GLOBALS, fxDocs, MUSIC_FIELDS, SOURCE_FIELDS, VISUAL_FIELDS, type FxDocs } from './fxlangDocs';
import { EN_DOCS_TEXT, withTexts, type DocsText } from './i18n/docsText';
import {
  ALTERNATE_LAYERS,
  BANKS,
  bankEntry,
  MINI,
  MINI_LAYERS,
  MUSIC_FUNCTIONS,
  MUSIC_METHODS,
  MUSIC_MORE_SOUNDS,
  MUSIC_SOUNDS,
  noteEntry,
  POLYMETER_LAYERS,
  type DocEntry,
} from './musicDocs';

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
  /**
   * Docs for names the runtime adds; always shown. A function is given the language (`locale`), for an app that
   * writes its own docs in several.
   */
  extraDocs?: ExtraDocs | ((locale: string) => ExtraDocs);
  /** The language of the texts, e.g. `'zh-TW'`; `'en'` by default. `text` must be in it. */
  locale?: string;
  /** The texts in `locale` (`loadDocsText`). English, from the tables themselves, by default. */
  text?: DocsText;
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
  /** A note name (c3, eb4) or MIDI number, described as a pitch. */
  noteEntry(token: string): DocEntry | null;
  /** `[`, `<` and `{` (and their closing brackets) when their group has commas: the parts play together. */
  readonly miniLayers: Record<string, DocEntry>;
  /** Scale names for `.scale("root:name")`, with what they sound like. */
  readonly scales: Record<string, string>;
  /** The visual primitives. */
  readonly fx: FxDocs;
  /** The visual half's own names: time, speed, stitch, scene, s0…s3, the math helpers. */
  readonly globals: Record<string, DocEntry>;
  /** The fields of `m` / `music`, `v` / `visual` and the picture sources `s0`…`s3`. */
  readonly fields: { readonly music: Record<string, DocEntry>; readonly visual: Record<string, DocEntry>; readonly source: Record<string, DocEntry> };
  /** The language the texts are in. */
  readonly locale: string;
  /** The texts themselves, for the editor's own sentences (`templates`). */
  readonly text: DocsText;
}

function only(entries: Record<string, DocEntry>, names: readonly string[] | undefined): Record<string, DocEntry> {
  if (!names) return entries;
  const known = new Set(names);
  return Object.fromEntries(Object.entries(entries).filter(([name]) => known.has(name)));
}

export function resolveDocs({
  vocabulary,
  extraDocs: extra = {},
  banks = BANKS,
  sounds,
  soundsInBank,
  locale = 'en',
  text = EN_DOCS_TEXT,
}: PatternDocsOptions = {}): PatternDocs {
  const extraDocs = typeof extra === 'function' ? extra(locale) : extra;
  const extraBanks = extraDocs.banks ?? {};
  const extraSounds = extraDocs.sounds ?? {};
  const allSounds = withTexts(MUSIC_SOUNDS, text.musicSounds);
  const baseSounds = sounds ? only(allSounds, sounds) : allSounds;
  const layers = text.miniLayers;
  const moreSounds = sounds
    ? [...new Set(sounds)].filter((name) => !(name in baseSounds) && !(name in extraSounds))
    : MUSIC_MORE_SOUNDS;
  return {
    functions: { ...only(withTexts(MUSIC_FUNCTIONS, text.musicFunctions), vocabulary?.functions), ...extraDocs.functions },
    methods: { ...only(withTexts(MUSIC_METHODS, text.musicMethods), vocabulary?.methods), ...extraDocs.methods },
    miniNotation: only(withTexts(MINI, text.mini), vocabulary?.miniNotation),
    sounds: { ...baseSounds, ...extraSounds },
    moreSounds,
    // the app's own first
    banks: [...Object.keys(extraBanks), ...banks.filter((name) => !(name in extraBanks))],
    bankDocs: extraBanks,
    bankEntry: (name) => extraBanks[name] ?? bankEntry(name, text.templates),
    soundsInBank: soundsInBank ?? (() => undefined),
    noteEntry: (token) => noteEntry(token, text.templates),
    miniLayers: {
      '[': { ...MINI_LAYERS, text: layers.brackets },
      ']': { ...MINI_LAYERS, text: layers.brackets },
      '<': { ...ALTERNATE_LAYERS, text: layers.alternate },
      '>': { ...ALTERNATE_LAYERS, text: layers.alternate },
      '{': { ...POLYMETER_LAYERS, text: layers.polymeter },
      '}': { ...POLYMETER_LAYERS, text: layers.polymeter },
    },
    scales: text.scales,
    fx: fxDocs(text === EN_DOCS_TEXT ? undefined : text),
    globals: withTexts(FX_GLOBALS, text.fxGlobals),
    fields: {
      music: withTexts(MUSIC_FIELDS, text.musicFields),
      visual: withTexts(VISUAL_FIELDS, text.visualFields),
      source: withTexts(SOURCE_FIELDS, text.sourceFields),
    },
    locale,
    text,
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
