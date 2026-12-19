/**
 * A song saved as a file: `<name>.json`, the same JSON for every app that plays songs (Cymal saves and
 * opens it; Audiovisual keeps one per song as `public/songs/<id>/song.json` and downloads it as `<id>.json`).
 *
 * ```json
 * { "format": "cymal", "version": 1, "title": "Night Drive", "audio": { "code": "setcps(…)\n$: s(\"bd\")" } }
 * ```
 *
 * `format` names the app the song was made for: `"cymal"` (code only) or `"audiovisual"` (code plus a visual
 * preset, lyrics and a chart next to it). Either app opens either format; saving keeps the file's format.
 *
 * Only `audio.code` is required to open a file. Every other field (an app's visual settings, a song's id,
 * artist, mix settings) is kept as it is, so a file opened in one app and saved again loses nothing the
 * other app wrote. Files written before `format` and `version` existed (Audiovisual's song folders) open
 * as `"audiovisual"`, version 1.
 */

/** The apps a song file can be made for. */
export const SONG_FILE_FORMATS = ['cymal', 'audiovisual'] as const;
export type SongFileFormat = (typeof SONG_FILE_FORMATS)[number];
/** The newest version this code reads and the one it writes. */
export const SONG_FILE_VERSION = 1;

export interface SongFile {
  format: SongFileFormat;
  version: number;
  title?: string;
  audio: { code: string; [key: string]: unknown };
  [key: string]: unknown;
}

export type SongFileParse = { ok: true; song: SongFile } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Reads a song file's text. Anything that isn't one comes back with a message for the user. */
export function parseSongFile(text: string): SongFileParse {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not JSON.' };
  }
  if (!isRecord(data)) return { ok: false, error: 'This file is not a song.' };
  const format = data.format === undefined ? 'audiovisual' : data.format;
  if (!SONG_FILE_FORMATS.includes(format as SongFileFormat)) {
    return { ok: false, error: 'This file is not a song.' };
  }
  const version = data.version === undefined ? 1 : data.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: 'This song file has an unknown version.' };
  }
  if (version > SONG_FILE_VERSION) {
    return { ok: false, error: `This song was saved by a newer version (file version ${version}). Update the app to open it.` };
  }
  if (!isRecord(data.audio) || typeof data.audio.code !== 'string') {
    return { ok: false, error: 'This file is not a song: it has no code.' };
  }
  const title = typeof data.title === 'string' ? data.title : undefined;
  return {
    ok: true,
    song: { ...data, format: format as SongFileFormat, version, title, audio: { ...data.audio, code: data.audio.code } },
  };
}

/**
 * A song file with new code and title, written at the current version. `base` is the file it came from, whose
 * format and other fields are kept; without one, a new file of `format`.
 */
export function songWith(
  base: SongFile | null,
  changes: { code: string; title?: string },
  format: SongFileFormat,
): SongFile {
  const title = changes.title ?? base?.title;
  return {
    ...(base ?? {}),
    format: base?.format ?? format,
    version: SONG_FILE_VERSION,
    ...(title !== undefined ? { title } : {}),
    audio: { ...(base?.audio ?? {}), code: changes.code },
  };
}

/** The file's text: `format` and `version` first, two-space indent, a final newline. */
export function serializeSongFile(song: SongFile): string {
  const { format, version, ...rest } = song;
  return `${JSON.stringify({ format, version, ...rest }, null, 2)}\n`;
}

/** A file name for a song: its name with the characters file systems reject replaced, and `.json`. */
export function songFileName(name: string, fallback = 'song'): string {
  const base = name.replace(/\.json$/i, '').replace(/[\\/:*?"<>|]+/g, '-').trim();
  return `${base || fallback}.json`;
}

/** The song's name from a file name: without the folder and `.json`. */
export function songNameFromFileName(fileName: string): string {
  return fileName.replace(/^.*[\\/]/, '').replace(/\.json$/i, '');
}
