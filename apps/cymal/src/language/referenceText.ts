import type { CymalLocale } from '../i18n';
import type { GroupTitle } from './sections';

/**
 * The reference's own words, in each of Cymal's languages; the entries' texts come from the editor's docs. Each
 * language is a whole `ReferenceText`, so a group or section added without its translation fails the typecheck.
 */

export type SectionId =
  | 'functions'
  | 'methods'
  | 'mini-notation'
  | 'scales'
  | 'sounds'
  | 'visual-globals'
  | 'visual-sources'
  | 'visual-methods';

export type SoundGroup = 'drums' | 'bass' | 'synths' | 'piano' | 'vcsl';

export interface ReferenceText {
  /** The file each language is written to, beside README.md. */
  file: string;
  /** How the language calls itself, for the links between the files. */
  name: string;
  title: string;
  /** `{{command}}`: the command that writes the files again. */
  generated: string;
  intro: string;
  /** What Cymal promises about these names. */
  stabilityTitle: string;
  stability: string[];
  /** How a snippet is put together. */
  snippetTitle: string;
  snippetIntro: string;
  snippet: string[];
  /** After a name, before what it is: `': '` or `'：'`. */
  colon: string;
  /** At the end of a list of names. */
  period: string;
  /** Before the links to the other languages. */
  otherLanguages: string;
  contents: string;
  provisional: string;
  columnName: string;
  columnWhat: string;
  alsoAvailable: string;
  available: string;
  sections: Record<SectionId, { title: string; intro: string }>;
  symbols: string;
  scales: string;
  banks: string;
  sounds: Record<SoundGroup, string>;
  groups: Record<GroupTitle, string>;
}

const EN: ReferenceText = {
  file: 'LANGUAGE-REFERENCE.md',
  name: 'English',
  title: 'Cymal language reference',
  generated: "Generated from the editor's docs by apps/cymal/src/language/. Do not edit by hand: run `{{command}}`.",
  intro:
    "What Cymal promises about its language, how a snippet is put together, and every name Cymal's editor completes and explains, with the same signature and text as its tooltips.",
  stabilityTitle: 'Stability',
  stability: [
    'Code that uses only the names below keeps working, and keeps sounding and looking the same, across 1.x.',
    'Groups marked *provisional* (the advanced `fxlang` 3D, raymarching and flow primitives) may still change before 1.0.',
    'Other functions and methods of the underlying Strudel evaluator may work, but sit outside this promise.',
  ],
  snippetTitle: 'Snippet structure',
  snippetIntro: 'A Cymal snippet is JavaScript evaluated in a shared scope for music and visuals:',
  snippet: [
    '**Tempo:** call `setcps(cyclesPerSecond)` or `setcpm(cyclesPerMinute)` at the top.',
    '**Music:** use `$:` / `$name:` labeled blocks (stacked automatically), or end with a top-level pattern expression (`stack(...)`, `arrange(...)`, `note(...)`, `s(...)`). A snippet with only a visual plays silence.',
    '**Visual:** end a visual chain with `.out()` to replace the active Visual preset. Intermediate visual stages stay unbounded HDR; output is clamped to `[0, 1]` once at `.out()`.',
  ],
  colon: ': ',
  period: '.',
  otherLanguages: 'Also in',
  contents: 'Contents',
  provisional: 'provisional',
  columnName: 'Name',
  columnWhat: 'What it is',
  alsoAvailable: 'Also available',
  available: 'Available',
  sections: {
    functions: {
      title: 'Music: functions',
      intro: 'Called on their own, to start a pattern, combine patterns, set the tempo or make a signal.',
    },
    methods: { title: 'Music: pattern methods', intro: 'Called on a pattern, as in `s("bd sd").gain(0.8)`.' },
    'mini-notation': {
      title: 'Music: mini-notation',
      intro: 'Written inside the quotes of a pattern string, as in `s("bd*2 [sd sd]")`.',
    },
    scales: { title: 'Music: scales', intro: 'Names for `.scale("root:name")`, as in `n("0 2 4").scale("C:minor")`.' },
    sounds: { title: 'Music: sounds', intro: 'Names for `s("…")`. Licences and sources are in [CREDITS.md](CREDITS.md).' },
    'visual-globals': {
      title: 'Visuals: globals',
      intro: 'Names the visual half of a snippet can use on their own, and the fields on `m`, `v` and `s0`…`s3`.',
    },
    'visual-sources': {
      title: 'Visuals: sources',
      intro: 'Called on their own, to start a visual chain, as in `osc(10).kaleid(4).out()`.',
    },
    'visual-methods': { title: 'Visuals: methods', intro: 'Called on a visual. A chain ends with `.out()`.' },
  },
  symbols: 'Symbols',
  scales: 'Scales',
  banks: 'Banks, for `.bank("…")`',
  sounds: {
    drums: 'Built-in drum kit (MIT)',
    bass: 'Bass (MIT)',
    synths: 'Synths and noise',
    piano: 'Piano (CC BY 3.0)',
    vcsl: 'VCSL (CC0 1.0)',
  },
  groups: {
    'Pattern constructors': 'Pattern constructors',
    Combinators: 'Combinators',
    Tempo: 'Tempo',
    'Continuous signals': 'Continuous signals',
    'Sound and pitch': 'Sound and pitch',
    'Level and stereo': 'Level and stereo',
    Filters: 'Filters',
    'Space and distortion': 'Space and distortion',
    'Envelope and modulation': 'Envelope and modulation',
    'Sample playback': 'Sample playback',
    'Timing and structure': 'Timing and structure',
    'Signals and randomness': 'Signals and randomness',
    'Visual metadata': 'Visual metadata',
    Program: 'Program',
    'Images and video': 'Images and video',
    'Music features': 'Music features',
    'Scene timing (inside `stitch`)': 'Scene timing (inside `stitch`)',
    Math: 'Math',
    'Colour (`Color2D`)': 'Colour (`Color2D`)',
    '2D noise (`SField2D`)': '2D noise (`SField2D`)',
    '2D shapes (`Sdf2D`)': '2D shapes (`Sdf2D`)',
    '3D shapes (`Sdf3D`)': '3D shapes (`Sdf3D`)',
    '3D noise (`SField3D`)': '3D noise (`SField3D`)',
    'Flow fields': 'Flow fields',
    Output: 'Output',
    '2D and shared transforms': '2D and shared transforms',
    '3D transforms': '3D transforms',
    'Colour and post effects': 'Colour and post effects',
    '2D field and normal shading': '2D field and normal shading',
    '2D shape rendering': '2D shape rendering',
    'Shape modifiers': 'Shape modifiers',
    '3D volume and field modifiers': '3D volume and field modifiers',
    '3D renderers': '3D renderers',
    Blending: 'Blending',
    'Shape booleans': 'Shape booleans',
    '3D surface warping': '3D surface warping',
  },
};

const ZH_TW: ReferenceText = {
  file: 'LANGUAGE-REFERENCE.zh-TW.md',
  name: '繁體中文',
  title: 'Cymal 語言參考',
  generated: '由 apps/cymal/src/language/ 從編輯器的文件產生。請勿手動編輯：執行 `{{command}}`。',
  intro: 'Cymal 對語言的承諾、snippet 的寫法，以及 Cymal 編輯器會自動完成並說明的每個名稱，簽名與說明都和編輯器的提示相同。',
  stabilityTitle: '穩定性',
  stability: [
    '只使用以下名稱的程式碼，在整個 1.x 版本中都能繼續執行，聽起來、看起來也都一樣。',
    '標示為 *暫定* 的分組（進階的 `fxlang` 3D、光線步進與流場元件）在 1.0 之前仍可能變動。',
    '底層 Strudel 求值器的其他函式與方法可能也能用，但不在這個承諾之內。',
  ],
  snippetTitle: 'Snippet 結構',
  snippetIntro: 'Cymal 的 snippet 是 JavaScript，音樂和視覺在同一個作用域裡求值：',
  snippet: [
    '**速度：**在最上面呼叫 `setcps(cyclesPerSecond)` 或 `setcpm(cyclesPerMinute)`。',
    '**音樂：**使用 `$:`／`$name:` 標籤區塊（會自動疊在一起），或以最外層的 pattern 運算式結尾（`stack(...)`、`arrange(...)`、`note(...)`、`s(...)`）。只有視覺的 snippet 會播放靜音。',
    '**視覺：**視覺鏈以 `.out()` 結尾，取代目前的 Visual 預設。中間的視覺階段保持不設上限的 HDR；輸出只在 `.out()` 時夾到 `[0, 1]` 一次。',
  ],
  colon: '：',
  period: '。',
  otherLanguages: '其他語言',
  contents: '目錄',
  provisional: '暫定',
  columnName: '名稱',
  columnWhat: '說明',
  alsoAvailable: '另外還有',
  available: '可用',
  sections: {
    functions: { title: '音樂：函式', intro: '單獨呼叫，用來開始一個 pattern、組合 pattern、設定速度或產生訊號。' },
    methods: { title: '音樂：pattern 方法', intro: '在 pattern 上呼叫，例如 `s("bd sd").gain(0.8)`。' },
    'mini-notation': { title: '音樂：mini-notation', intro: '寫在 pattern 字串的引號裡，例如 `s("bd*2 [sd sd]")`。' },
    scales: { title: '音樂：音階', intro: '`.scale("root:name")` 用的名稱，例如 `n("0 2 4").scale("C:minor")`。' },
    sounds: { title: '音樂：聲音', intro: '`s("…")` 用的名稱。授權與來源請見 [CREDITS.md](CREDITS.md)。' },
    'visual-globals': {
      title: '視覺：全域名稱',
      intro: '程式碼的視覺部分可以單獨使用的名稱，以及 `m`、`v` 和 `s0`…`s3` 上的欄位。',
    },
    'visual-sources': { title: '視覺：來源', intro: '單獨呼叫，用來開始一條視覺鏈，例如 `osc(10).kaleid(4).out()`。' },
    'visual-methods': { title: '視覺：方法', intro: '在視覺上呼叫。一條鏈以 `.out()` 結尾。' },
  },
  symbols: '符號',
  scales: '音階',
  banks: '音色組，用於 `.bank("…")`',
  sounds: {
    drums: '內建鼓組（MIT）',
    bass: '貝斯（MIT）',
    synths: '合成器與雜訊',
    piano: '鋼琴（CC BY 3.0）',
    vcsl: 'VCSL（CC0 1.0）',
  },
  groups: {
    'Pattern constructors': '建立 pattern',
    Combinators: '組合',
    Tempo: '速度',
    'Continuous signals': '連續訊號',
    'Sound and pitch': '聲音與音高',
    'Level and stereo': '音量與立體聲',
    Filters: '濾波器',
    'Space and distortion': '空間與失真',
    'Envelope and modulation': '包絡與調變',
    'Sample playback': '取樣播放',
    'Timing and structure': '時間與結構',
    'Signals and randomness': '訊號與隨機',
    'Visual metadata': '視覺標記',
    Program: '程式',
    'Images and video': '圖片與影片',
    'Music features': '音樂特徵',
    'Scene timing (inside `stitch`)': '場景時間（在 `stitch` 裡）',
    Math: '數學',
    'Colour (`Color2D`)': '顏色（`Color2D`）',
    '2D noise (`SField2D`)': '2D 雜訊（`SField2D`）',
    '2D shapes (`Sdf2D`)': '2D 形狀（`Sdf2D`）',
    '3D shapes (`Sdf3D`)': '3D 形狀（`Sdf3D`）',
    '3D noise (`SField3D`)': '3D 雜訊（`SField3D`）',
    'Flow fields': '流場',
    Output: '輸出',
    '2D and shared transforms': '2D 與共用變換',
    '3D transforms': '3D 變換',
    'Colour and post effects': '顏色與後製效果',
    '2D field and normal shading': '2D 場與法線著色',
    '2D shape rendering': '2D 形狀算繪',
    'Shape modifiers': '形狀修飾',
    '3D volume and field modifiers': '3D 體積與場的修飾',
    '3D renderers': '3D 算繪器',
    Blending: '混合',
    'Shape booleans': '形狀布林運算',
    '3D surface warping': '3D 表面扭曲',
  },
};

export const REFERENCE_TEXT: Record<CymalLocale, ReferenceText> = { en: EN, 'zh-TW': ZH_TW };
