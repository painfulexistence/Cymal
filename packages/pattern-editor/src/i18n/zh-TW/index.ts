import type { DocsText } from '../docsText';
import { FX_TEXT_ZH_TW } from './fx';
import { MUSIC_TEXT_ZH_TW } from './music';

/** The docs in Traditional Chinese (Taiwan). Loaded on its own, when the editor switches to zh-TW. */
export const ZH_TW_DOCS_TEXT: DocsText = {
  ...MUSIC_TEXT_ZH_TW,
  ...FX_TEXT_ZH_TW,
  templates: {
    note: '音符 {{name}}：MIDI {{midi}}。八度數字越大音越高，4 大約在中央 C 附近。',
    noteNoOctave: '音符 {{name}}（沒寫八度時為第 3 八度）：MIDI {{midi}}。八度數字越大音越高，4 大約在中央 C 附近。',
    midi: 'MIDI 音符 {{token}}：{{name}}。60 是中央 C。',
    bank: '鼓機音色組：{{name}}。它的 bd、sd、hh… 會取代預設的鼓組。',
    hit: '一下打擊：pattern 在這一步發聲。寫 ~（或 f／0）的步則休止。',
    visualPrimitive: '一個視覺基本元件。',
    both: '用在音樂上：{{music}}\n用在視覺上：{{visual}}',
  },
};
