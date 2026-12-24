import {
  FX_GLOBALS,
  FX_TEXT,
  MUSIC_FIELDS,
  OUT_ENTRY,
  SOURCE_FIELDS,
  VISUAL_FIELDS,
  type FxGlobalName,
  type FxTextName,
  type MusicFieldName,
  type SourceFieldName,
  type VisualFieldName,
} from '../fxlangDocs';
import {
  ALTERNATE_LAYERS,
  MINI,
  MINI_LAYERS,
  MUSIC_FUNCTIONS,
  MUSIC_METHODS,
  MUSIC_SOUNDS,
  POLYMETER_LAYERS,
  SCALES,
  type DocEntry,
  type MiniSymbol,
  type MusicFunctionName,
  type MusicMethodName,
  type MusicSoundName,
  type ScaleName,
} from '../musicDocs';
import { EN_TEMPLATES, type DocsTemplates } from './templates';

/**
 * The prose of the editor's docs, in one language. The English tables (musicDocs, fxlangDocs) are the source:
 * names, signatures and examples are code and stay as they are; only the texts are translated. A translation
 * is a whole `DocsText`, so a name added to a table without a translation fails the typecheck.
 */
export interface DocsText {
  musicFunctions: Record<MusicFunctionName, string>;
  musicMethods: Record<MusicMethodName, string>;
  mini: Record<MiniSymbol, string>;
  /** A bracket whose group has commas: the parts play together. */
  miniLayers: Record<MiniLayer, string>;
  scales: Record<ScaleName, string>;
  musicSounds: Record<MusicSoundName, string>;
  fxText: Record<FxTextName, string>;
  fxGlobals: Record<FxGlobalName, string>;
  musicFields: Record<MusicFieldName, string>;
  visualFields: Record<VisualFieldName, string>;
  sourceFields: Record<SourceFieldName, string>;
  /** `.out()`. */
  out: string;
  /** Texts with names filled in: `{{name}}` is replaced. */
  templates: DocsTemplates;
}

export type { DocsTemplates };

export type MiniLayer = 'brackets' | 'alternate' | 'polymeter';

/** The languages the docs are written in. */
export const DOCS_LOCALES = ['en', 'zh-TW'] as const;
export type DocsLocale = (typeof DOCS_LOCALES)[number];

const texts = <K extends string>(table: Record<K, DocEntry>): Record<K, string> =>
  Object.fromEntries(Object.entries<DocEntry>(table).map(([name, entry]) => [name, entry.text])) as Record<K, string>;

/** English: the tables' own texts. */
export const EN_DOCS_TEXT: DocsText = {
  musicFunctions: texts(MUSIC_FUNCTIONS as Record<MusicFunctionName, DocEntry>),
  musicMethods: texts(MUSIC_METHODS as Record<MusicMethodName, DocEntry>),
  mini: texts(MINI as Record<MiniSymbol, DocEntry>),
  miniLayers: { brackets: MINI_LAYERS.text, alternate: ALTERNATE_LAYERS.text, polymeter: POLYMETER_LAYERS.text },
  scales: SCALES as Record<ScaleName, string>,
  musicSounds: texts(MUSIC_SOUNDS as Record<MusicSoundName, DocEntry>),
  fxText: FX_TEXT as Record<FxTextName, string>,
  fxGlobals: texts(FX_GLOBALS as Record<FxGlobalName, DocEntry>),
  musicFields: texts(MUSIC_FIELDS as Record<MusicFieldName, DocEntry>),
  visualFields: texts(VISUAL_FIELDS as Record<VisualFieldName, DocEntry>),
  sourceFields: texts(SOURCE_FIELDS as Record<SourceFieldName, DocEntry>),
  out: OUT_ENTRY.text,
  templates: EN_TEMPLATES,
};

/** `table` with each entry's text from `text`, where it has one. */
export function withTexts(table: Record<string, DocEntry>, text: Record<string, string>): Record<string, DocEntry> {
  return Object.fromEntries(Object.entries(table).map(([name, entry]) => [name, name in text ? { ...entry, text: text[name]! } : entry]));
}

/** The docs' text in `locale`, loaded when first asked for: English is built in, the others are separate chunks. */
export async function loadDocsText(locale: string): Promise<DocsText> {
  if (locale === 'zh-TW') return (await import('./zh-TW')).ZH_TW_DOCS_TEXT;
  return EN_DOCS_TEXT;
}

/** The first of `languages` (an i18next instance's `languages`: the language, then its fallbacks) the docs have. */
export function docsLocaleOf(languages: readonly string[]): DocsLocale {
  for (const lng of languages) if ((DOCS_LOCALES as readonly string[]).includes(lng)) return lng as DocsLocale;
  return 'en';
}
