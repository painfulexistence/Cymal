import { golfSnippet, type GolfOptions } from '@cymal/pixi-effect';
import { MUSIC_FUNCTIONS } from '@cymal/pattern-editor';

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
 * The V overlay (an easter egg): the playing snippet, music and visual, as short and as cryptic as it
 * gets without changing what it does. Code that doesn't parse isn't playing, so it is shown as written.
 */
export function golfOverlay(code: string): string | null {
  if (!code.trim()) return null;
  try {
    return golfSnippet(code, { isReserved, aliases: MUSIC_ALIASES }).code;
  } catch {
    return code.trim();
  }
}
