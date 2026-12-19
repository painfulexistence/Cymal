import { golfSnippet, type GolfOptions } from '@cymal/pixi-effect';
import { findDataUrls, MUSIC_FUNCTIONS } from '@cymal/pattern-editor';

/**
 * Shorter names the music language accepts for the same thing. Each pair was found by running both
 * spellings through the engine and comparing the notes they make (3 patterns × 7 kinds of argument,
 * identical every time); none comes from Strudel's source or docs.
 */
export const MUSIC_ALIASES: NonNullable<GolfOptions['aliases']> = {
  methods: {
    lpf: 'lp',
    cutoff: 'lp',
    hpf: 'hp',
    bpf: 'bp',
    resonance: 'lpq',
    orbit: 'o',
    distort: 'dist',
    attack: 'att',
    decay: 'dec',
    sustain: 'sus',
    release: 'rel',
    delaytime: 'dt',
    delayfeedback: 'dfb',
    lpenv: 'lpe',
    lpattack: 'lpa',
    lpdecay: 'lpd',
    vibmod: 'vmod',
    velocity: 'vel',
    size: 'sz',
    roomsize: 'sz',
    segment: 'seg',
    legato: 'clip',
    sound: 's',
  },
  globals: { sound: 's', slowcat: 'cat' },
};

const MUSIC_NAMES = new Set(Object.keys(MUSIC_FUNCTIONS));
/** New names must not take one the music side or the page already gives meaning to. */
const isReserved = (name: string) => MUSIC_NAMES.has(name) || name in globalThis;

/**
 * The overlay is text drawn on the stage, with a dark backdrop: past about half a screen of it the
 * stage is hidden, and far past that the text no longer fits a texture.
 */
export const MAX_OVERLAY_LENGTH = 4000;

/** What the overlay can show of `text`: images a snippet carries as their size (as the editor does), and an end. */
function fitForOverlay(text: string): string {
  let out = '';
  let at = 0;
  for (const hit of findDataUrls(text)) {
    out += text.slice(at, hit.from) + hit.label;
    at = hit.to;
  }
  out += text.slice(at);
  return out.length > MAX_OVERLAY_LENGTH ? `${out.slice(0, MAX_OVERLAY_LENGTH - 2)} …` : out;
}

/**
 * The V overlay (an easter egg): the playing snippet, music and visual, as short and as cryptic as it
 * gets without changing what it does. Code that doesn't parse isn't playing, so it is shown as written.
 */
export function golfOverlay(code: string): string | null {
  if (!code.trim()) return null;
  try {
    return fitForOverlay(golfSnippet(code, { isReserved, aliases: MUSIC_ALIASES }).code);
  } catch {
    return fitForOverlay(code.trim());
  }
}
