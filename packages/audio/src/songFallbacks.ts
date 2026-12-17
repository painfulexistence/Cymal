// SPDX-License-Identifier: MIT
/**
 * The song-wide values a note falls back to when it sets none itself, and the sound of a note that names none.
 * Pure: no Web Audio, no clock.
 */

/** The sound of a note that names none. */
export const DEFAULT_SOUND = 'triangle';

/** The song-wide values (RTPC) that act as per-note fallbacks. */
export interface NoteFallbacks {
  readonly lpfHz: number;
  readonly hpfHz: number;
  readonly distort: number;
  readonly reverbWet: number;
  readonly delayWet: number;
}

/**
 * The song-wide fallbacks, only where the note sets nothing itself. Below a threshold a value means "off" and
 * adds nothing.
 *
 * The low- and high-pass fallbacks are written as `lpf` / `hpf`, while Superdough's note effects read `cutoff` /
 * `hcutoff`, so on Superdough's voices they have no effect. Kept as it is; making them apply to every note is a
 * decision of its own.
 */
export function withSongFallbacks(params: Readonly<Record<string, unknown>>, song: NoteFallbacks): Record<string, unknown> {
  const out: Record<string, unknown> = { ...params };
  if (out.lpf === undefined && out.cutoff === undefined && song.lpfHz < 16000) out.lpf = song.lpfHz;
  if (out.hpf === undefined && song.hpfHz > 30) out.hpf = song.hpfHz;
  if (out.distort === undefined && song.distort > 0.005) out.distort = song.distort;
  if (out.room === undefined && song.reverbWet > 0.01) out.room = song.reverbWet;
  if (out.delay === undefined && song.delayWet > 0.01) out.delay = song.delayWet;
  return out;
}
