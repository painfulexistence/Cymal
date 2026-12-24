import type { Extension } from '@codemirror/state';
import type { i18n as I18n } from 'i18next';
import { patternCompletion } from './completion';
import { dataUrlFolding } from './dataUrls';
import { patternDocs, resolveDocs, type PatternDocsOptions } from './docs';
import { localizedDocs } from './i18n/editorDocs';
import { imageDrop } from './imageDrop';
import { patternTooltips } from './tooltips';

/**
 * CodeMirror support for snippet code, where music patterns and fxlang visuals share one program: completion and
 * tooltips that explain functions, methods, mini-notation, sounds and notes, and tell a music chain from a visual
 * one. What music names it offers comes from the options: the pattern runtime's vocabulary, and the app's own docs.
 */

export interface PatternEditorOptions extends PatternDocsOptions {
  /**
   * The editor runs on a touch screen: the completion list opens only after `.` or inside a sound / bank / scale
   * string (or on Ctrl-Space), above the cursor; tooltips open on press and hold.
   */
  touch?: boolean;
  /**
   * Told when something dropped on the editor could not become a picture of the script (not an image,
   * a video, no source left), in words for the person. A console warning unless given.
   */
  onDropError?: (message: string) => void;
  /**
   * An i18next instance: the docs are in its language (English when they aren't written in it), and follow it
   * when it changes. Without one, and with neither `locale` nor `text`, they are in English.
   */
  i18n?: I18n;
}

/**
 * Completion and tooltips for snippet code, image files dropped on it turned into `s0.initImage(...)`
 * lines, and the long `data:` URLs of those shown folded.
 */
export function patternEditor({ touch = false, onDropError, i18n, ...docs }: PatternEditorOptions = {}): Extension {
  return [
    i18n ? localizedDocs(i18n, docs) : patternDocs.of(resolveDocs(docs)),
    patternTooltips,
    patternCompletion({ touch }),
    dataUrlFolding,
    imageDrop({ onError: onDropError }),
  ];
}

export { completionSource, patternCompletion } from './completion';
export { dataUrlFolding, findDataUrls, foldedDataUrls, type DataUrlHit } from './dataUrls';
export {
  DROP_MAX_SIDE,
  droppedFileRefusal,
  fitWithin,
  GIF_MAX_BYTES,
  imageDrop,
  placeDroppedImage,
  shrinkImage,
  sourceOnLine,
  type DroppedImagePlace,
  type ImageDropOptions,
} from './imageDrop';
export { patternDocs, resolveDocs, type ExtraDocs, type PatternDocs, type PatternDocsOptions } from './docs';
export type { DocEntry } from './musicDocs';
export { DOCS_LOCALES, docsLocaleOf, EN_DOCS_TEXT, loadDocsText, type DocsLocale, type DocsText } from './i18n/docsText';
export { docsTextFor, localizedDocs, PATTERN_DOCS_NS } from './i18n/editorDocs';
export { docAt, HOLD_MS, patternTooltips, renderDoc, type DocHit } from './tooltips';
// The docs themselves, for apps that check their own code is covered
export { FX_GLOBALS, fxDocs, MUSIC_FIELDS, SOURCE_FIELDS, VISUAL_FIELDS } from './fxlangDocs';
export { MINI, MUSIC_FUNCTIONS, MUSIC_METHODS, MUSIC_SOUNDS, noteEntry, SCALES, SYNTH_SOUNDS, VCSL_SOUNDS } from './musicDocs';
