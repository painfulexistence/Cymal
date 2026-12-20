// A song carried in a link: the song file, compressed, after the #.
import { serializeSongFile, songWith } from '@cymal/audio';
import { describe, expect, it } from 'vitest';
import { decodeShare, encodeShare, hasShare, SHARE_MAX_BYTES, SHARE_MAX_LENGTH, SHARE_WARN_LENGTH, shareUrl, shareVerdict } from './shareLink';
import { STARTER_TRACKS } from './starterTracks';

const song = (code: string, title = 'My song') => songWith(null, { code, title }, 'cymal');
const CODE = 'setcps(120/60/4)\n\n$: s("bd*4").gain(0.9)\n$: note("c3 e3 g3").s("sawtooth")\n';

/** A payload as encodeShare makes one, from any text. */
async function hashOf(text: string): Promise<string> {
  const bytes = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `#s=1.${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

describe('a song in a link', () => {
  it('comes back as it went in', async () => {
    const hash = await encodeShare(song(CODE));
    expect(hash).toMatch(/^#s=1\.[A-Za-z0-9_-]+$/);
    const back = await decodeShare(hash);
    expect(back).toEqual({ ok: true, name: 'My song', song: song(CODE) });
  });

  it('keeps what a link must not break: letters outside ASCII, and every character of the code', async () => {
    const code = 'setcps(80/60/4)\n// 雨音ノート — “quotes” & <tags> + % # ?\n$: s("bd")\n';
    const back = await decodeShare(await encodeShare(song(code, '雨音ノート')));
    expect(back && back.ok && back.song.audio.code).toBe(code);
    expect(back && back.ok && back.name).toBe('雨音ノート');
  });

  it('is compressed: a demo song takes well under half of its own length', async () => {
    const demo = STARTER_TRACKS.find((t) => t.id === 'glacier')!;
    const hash = await encodeShare(song(demo.code, 'Glacier'));
    expect(hash.length).toBeLessThan(serializeSongFile(song(demo.code, 'Glacier')).length * 0.5);
  });

  it('is found after the #, alone or among other things there', () => {
    expect(hasShare('#s=1.abc')).toBe(true);
    expect(hasShare('#x=1&s=1.abc')).toBe(true);
    expect(hasShare('')).toBe(false);
    expect(hasShare('#section')).toBe(false);
    expect(hasShare('#notes=1.abc')).toBe(false);
  });

  it('is nothing when the link carries no song', async () => {
    expect(await decodeShare('')).toBeNull();
    expect(await decodeShare('#section')).toBeNull();
  });
});

describe('a link that cannot be opened', () => {
  it('says so, and why: made by a newer Cymal, broken data, or not a song', async () => {
    expect(await decodeShare('#s=2.abc')).toEqual({ ok: false, error: 'This link was made by a newer Cymal.' });
    expect(await decodeShare('#s=1.!!!')).toEqual({ ok: false, error: 'This link is damaged: part of it is missing or changed.' });
    expect(await decodeShare('#s=1.AAAA')).toEqual({ ok: false, error: 'This link is damaged: part of it is missing or changed.' });
    const notASong = await decodeShare(await hashOf('{"hello":"world"}'));
    expect(notASong && !notASong.ok && notASong.error).toMatch(/^This link does not hold a song: /);
  });

  it('is refused when it unpacks to more than a song could be', async () => {
    // a megabyte and a half of one letter packs into a couple of thousand characters
    const hash = await hashOf('a'.repeat(SHARE_MAX_BYTES * 1.5));
    expect(hash.length).toBeLessThan(5000);
    expect(await decodeShare(hash)).toEqual({ ok: false, error: 'This link unpacks to more than a song could be.' });
  });

  it('is refused unread when it is longer than any link Cymal makes', async () => {
    expect(await decodeShare(`#s=1.${'A'.repeat(200_000)}`)).toEqual({ ok: false, error: 'This link is too long to be a song.' });
  });
});

describe('how long a link may be', () => {
  it('is fine up to 2,000 characters, long up to 8,000, and not made beyond', () => {
    expect([SHARE_WARN_LENGTH, SHARE_MAX_LENGTH]).toEqual([2000, 8000]);
    expect(shareVerdict(2000)).toBe('ok');
    expect(shareVerdict(2001)).toBe('long');
    expect(shareVerdict(8000)).toBe('long');
    expect(shareVerdict(8001)).toBe('tooLong');
  });

  it('counts the whole link, page address included', async () => {
    const made = await shareUrl('https://play.cymal.app/', song(CODE));
    expect(made.url.startsWith('https://play.cymal.app/#s=1.')).toBe(true);
    expect(made.length).toBe(made.url.length);
    expect(made.verdict).toBe('ok');
    // what was after a # in the page address is replaced, not added to
    expect((await shareUrl('https://play.cymal.app/?x=1#old', song(CODE))).url).toMatch(/^https:\/\/play\.cymal\.app\/\?x=1#s=1\./);
  });

  it('a song too long for a link is told so', async () => {
    // text that does not compress: every line different
    let code = '';
    for (let i = 0; code.length < 40_000; i++) code += `$: note("${Math.sin(i).toString(36)} ${Math.cos(i).toString(36)}").s("x${i}")\n`;
    expect((await shareUrl('https://play.cymal.app/', song(code))).verdict).toBe('tooLong');
  });
});
