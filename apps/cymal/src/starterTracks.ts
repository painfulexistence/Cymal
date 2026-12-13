import type { StarterTrack } from './types';
import { AFTERGLOW } from './verses/afterglow';
import { AFTERIMAGE } from './verses/afterimage';
import { DEEP_FIELD } from './verses/deepField';
import { FOUNDRY } from './verses/foundry';
import { GLACIER } from './verses/glacier';
import { INK_BLOOM } from './verses/inkBloom';
import { MIDNIGHT_ACID } from './verses/midnightAcid';
import { MONSOON_MARKET } from './verses/monsoonMarket';
import { NEON_DRIVE } from './verses/neonDrive';
import { SIGNAL_LOST } from './verses/signalLost';
import { TUNNEL } from './verses/tunnel';
import { VAPOR_HORIZON } from './verses/vaporHorizon';

/**
 * The demo tracks. Each is a verse: Strudel music plus an fxlang visual (`.out()`), so its
 * `defaultVisual` is never drawn. Stars after the title rate how much there is to read in the
 * code, from ★ to ★★★★★. `bpm` is the engine's reading of the tempo (cps × 240).
 */
export const STARTER_TRACKS: StarterTrack[] = [
  { id: 'afterglow', title: 'Afterglow ★', bpm: 110, defaultVisual: 'none', code: AFTERGLOW },
  { id: 'neon-drive', title: 'Neon Drive ★', bpm: 124, defaultVisual: 'none', code: NEON_DRIVE },
  { id: 'midnight-acid', title: 'Midnight Acid ★', bpm: 132, defaultVisual: 'none', code: MIDNIGHT_ACID },
  { id: 'vapor-horizon', title: 'Vapor Horizon ★★', bpm: 88, defaultVisual: 'none', code: VAPOR_HORIZON },
  { id: 'ink-bloom', title: 'Ink Bloom ★★', bpm: 84, defaultVisual: 'none', code: INK_BLOOM },
  { id: 'deep-field', title: 'Deep Field ★★', bpm: 70, defaultVisual: 'none', code: DEEP_FIELD },
  { id: 'tunnel', title: 'Tunnel ★★★', bpm: 128, defaultVisual: 'none', code: TUNNEL },
  { id: 'foundry', title: 'Foundry ★★★', bpm: 112, defaultVisual: 'none', code: FOUNDRY },
  { id: 'afterimage', title: 'Afterimage ★★★★', bpm: 122, defaultVisual: 'none', code: AFTERIMAGE },
  { id: 'signal-lost', title: 'Signal Lost ★★★★', bpm: 92, defaultVisual: 'none', code: SIGNAL_LOST },
  { id: 'glacier', title: 'Glacier ★★★★★', bpm: 72, defaultVisual: 'none', code: GLACIER },
  { id: 'monsoon-market', title: 'Monsoon Market ★★★★★', bpm: 137, defaultVisual: 'none', code: MONSOON_MARKET },
];
