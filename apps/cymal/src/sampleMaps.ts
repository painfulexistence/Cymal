import { DEFAULT_STRUDEL_SAMPLE_MAPS } from '@cymal/music-lite';

/**
 * The sample maps Cymal loads, for live playback and export alike: Strudel's official ones (drum machines,
 * piano, Dirt-Samples) and VCSL. VCSL is the Versilian Community Sample Library (CC0) as Strudel publishes it: mallets
 * (glockenspiel, vibraphone, bowed vibraphone), harps and plucked strings, bells and chimes,
 * organs, orchestral toms and cymbal swells, used by the tutorial's post-rock options.
 *
 * Don't use a VCSL sound whose folder name has a comma (psaltery, kalimba, ocarina, shakers,
 * rope-tension and modern snares, the grand pianos, …): GitHub serves those files with an unquoted
 * `Content-Disposition` filename containing the comma, and Chrome rejects the response
 * (ERR_RESPONSE_HEADERS_MULTIPLE_CONTENT_DISPOSITION), so the sound stays silent.
 */
export const CYMAL_SAMPLE_MAPS: readonly string[] = [
  ...DEFAULT_STRUDEL_SAMPLE_MAPS,
  'https://raw.githubusercontent.com/felixroos/dough-samples/main/vcsl.json',
];
