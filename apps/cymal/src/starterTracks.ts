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
 * code, from ★ to ★★★★★. The tempo is in the code: `setcps(bpm / 60 / beats)`.
 */
export const STARTER_TRACKS: StarterTrack[] = [
  { id: 'afterglow', title: 'Afterglow ★', defaultVisual: 'none', code: AFTERGLOW },
  { id: 'neon-drive', title: 'Neon Drive ★', defaultVisual: 'none', code: NEON_DRIVE },
  { id: 'midnight-acid', title: 'Midnight Acid ★', defaultVisual: 'none', code: MIDNIGHT_ACID },
  { id: 'vapor-horizon', title: 'Vapor Horizon ★★', defaultVisual: 'none', code: VAPOR_HORIZON },
  { id: 'ink-bloom', title: 'Ink Bloom ★★', defaultVisual: 'none', code: INK_BLOOM },
  { id: 'deep-field', title: 'Deep Field ★★', defaultVisual: 'none', code: DEEP_FIELD },
  { id: 'tunnel', title: 'Tunnel ★★★', defaultVisual: 'none', code: TUNNEL },
  { id: 'foundry', title: 'Foundry ★★★', defaultVisual: 'none', code: FOUNDRY },
  { id: 'afterimage', title: 'Afterimage ★★★★', defaultVisual: 'none', code: AFTERIMAGE },
  { id: 'signal-lost', title: 'Signal Lost ★★★★', defaultVisual: 'none', code: SIGNAL_LOST },
  { id: 'glacier', title: 'Glacier ★★★★★', defaultVisual: 'none', code: GLACIER },
  { id: 'monsoon-market', title: 'Monsoon Market ★★★★★', defaultVisual: 'none', code: MONSOON_MARKET },
];
