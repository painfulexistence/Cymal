import { SYNTH_SOUNDS, VCSL_SOUNDS } from '@cymal/pattern-editor';
import bassManifest from '../public/samples/bass/manifest.json';
import drumsManifest from '../public/samples/drums/manifest.json';

/**
 * The sample maps Cymal loads by default, for live playback and export alike:
 * - Cymal built-in drums (`/samples/drums/manifest.json`, MIT): synthesized standard kit (`bd`, `sd`, `rim`,
 *   `cp`, `lt`, `mt`, `ht`, `hh`, `oh`, `cr`/`crash`, `rd`, `cb`) plus `.bank("808")` (`808_bd`..`808_cb`),
 *   4 variants per drum, bundled locally so basic drums work offline with a clear license.
 * - Cymal built-in bass (`/samples/bass/manifest.json`, MIT): multi-pitch synthesized `bass` (`C1`..`C4`).
 * - Salamander Grand Piano (`piano.json`, CC BY 3.0)
 * - VCSL (`vcsl.json`, CC0 1.0): Versilian Community Sample Library — mallets (glockenspiel,
 *   vibraphone, bowed vibraphone), harps and plucked strings, bells and chimes, organs,
 *   orchestral toms and cymbal swells, used by the demo verses and tutorial options.
 *
 * Both `tidal-drum-machines.json` and `Dirt-Samples.json` are intentionally omitted from the default maps
 * (as of 0.8.0) because their repositories carry no license statement.
 *
 * Don't use a VCSL sound whose folder name has a comma (psaltery, kalimba, ocarina, shakers,
 * rope-tension and modern snares, the grand pianos, …): GitHub serves those files with an unquoted
 * `Content-Disposition` filename containing the comma, and Chrome rejects the response
 * (ERR_RESPONSE_HEADERS_MULTIPLE_CONTENT_DISPOSITION), so the sound stays silent.
 */
const baseUrl = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

export const CYMAL_SAMPLE_MAPS: readonly string[] = [
  `${base}samples/drums/manifest.json`,
  `${base}samples/bass/manifest.json`,
  'https://raw.githubusercontent.com/felixroos/dough-samples/main/piano.json',
  'https://raw.githubusercontent.com/felixroos/dough-samples/main/vcsl.json',
];

/** Exact sound allowlist loaded by Cymal (derived from the bundled manifests + synths + piano + VCSL). */
export const CYMAL_SOUNDS: readonly string[] = [
  ...Object.keys(drumsManifest).filter((name) => !name.includes('_')),
  ...Object.keys(bassManifest),
  ...SYNTH_SOUNDS,
  'piano',
  ...VCSL_SOUNDS,
];
