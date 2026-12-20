/**
 * A song in a link: the song file (the same one Save writes), compressed, after the `#` of the page's
 * address, as `#s=1.<data>`. After the `#` so it is never sent to a server or written in its logs.
 *
 * A link's song is code, and code runs when it is opened. So reading a link only gives the song back
 * as data (`decodeShare`); the app asks before it opens one, showing the code. What a link may be is
 * bounded on the way in: how long it is, and how much it unpacks to.
 */
import { parseSongFile, serializeSongFile, type SongFile } from '@cymal/audio';

const KEY = 's';
const VERSION = '1';

/** Past this a link is still made, with a warning: chat apps and social sites cut long links or stop linking them. */
export const SHARE_WARN_LENGTH = 2000;
/** Past this no link is made: hardly anything carries one this long whole. The song is saved as a file instead. */
export const SHARE_MAX_LENGTH = 8000;
/** The most a link may unpack to: far above any song, far below what would hurt the page. */
export const SHARE_MAX_BYTES = 1024 * 1024;
/** The longest data read at all: well past what Cymal makes, so a link someone else made longer still opens. */
const MAX_DATA_LENGTH = 64 * 1024;

export type ShareVerdict = 'ok' | 'long' | 'tooLong';

export function shareVerdict(length: number): ShareVerdict {
  return length > SHARE_MAX_LENGTH ? 'tooLong' : length > SHARE_WARN_LENGTH ? 'long' : 'ok';
}

/** The share data after the `#`, when there is any. */
function shareData(hash: string): string | null {
  for (const part of hash.replace(/^#/, '').split('&')) {
    if (part.startsWith(`${KEY}=`)) return part.slice(KEY.length + 1);
  }
  return null;
}

/** Whether the part of an address after the `#` carries a song. */
export function hasShare(hash: string): boolean {
  return shareData(hash) !== null;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  try {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** The `#…` that carries `song`. Always compressed: there is one form to read. */
export async function encodeShare(song: SongFile): Promise<string> {
  const packed = new Blob([serializeSongFile(song)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return `#${KEY}=${VERSION}.${toBase64Url(new Uint8Array(await new Response(packed).arrayBuffer()))}`;
}

/** The link to `page` (its address, with or without a `#`) that opens `song`, and whether it is short enough to send. */
export async function shareUrl(page: string, song: SongFile): Promise<{ url: string; length: number; verdict: ShareVerdict }> {
  const url = page.replace(/#.*$/, '') + (await encodeShare(song));
  return { url, length: url.length, verdict: shareVerdict(url.length) };
}

/** Unpacks, stopping once there is more than `limit` bytes: a few bytes can stand for any amount. */
async function inflate(bytes: Uint8Array, limit: number): Promise<string | 'tooBig' | null> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        return 'tooBig';
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(all);
  } catch {
    return null;
  }
}

export type SharedSong = { ok: true; name: string; song: SongFile } | { ok: false; error: string };

/**
 * The song the part of an address after the `#` carries: `null` when it carries none, an error to show
 * when it cannot be read. Nothing of the song is run.
 */
export async function decodeShare(hash: string): Promise<SharedSong | null> {
  const data = shareData(hash);
  if (data === null) return null;
  const dot = data.indexOf('.');
  if (dot < 0 || data.slice(0, dot) !== VERSION) {
    return { ok: false, error: /^\d+\./.test(data) ? 'This link was made by a newer Cymal.' : 'This link is damaged: part of it is missing or changed.' };
  }
  if (data.length > MAX_DATA_LENGTH) return { ok: false, error: 'This link is too long to be a song.' };
  const damaged = { ok: false as const, error: 'This link is damaged: part of it is missing or changed.' };
  const bytes = fromBase64Url(data.slice(dot + 1));
  if (!bytes || bytes.length === 0) return damaged;
  const text = await inflate(bytes, SHARE_MAX_BYTES);
  if (text === 'tooBig') return { ok: false, error: 'This link unpacks to more than a song could be.' };
  if (text === null) return damaged;
  const parsed = parseSongFile(text);
  if (!parsed.ok) return { ok: false, error: `This link does not hold a song: ${parsed.error}` };
  return { ok: true, name: parsed.song.title?.trim() || 'Shared song', song: parsed.song };
}
