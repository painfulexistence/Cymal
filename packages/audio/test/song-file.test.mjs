// A song saved as a file (src/songFile.ts): what opens, what is refused, and that nothing is lost on re-save.
import { describe, expect, test } from 'vitest';
import {
  parseSongFile,
  serializeSongFile,
  songFileName,
  songNameFromFileName,
  songWith,
  SONG_FILE_VERSION,
} from '../src/songFile.ts';

describe('parseSongFile', () => {
  test('reads a saved song', () => {
    const r = parseSongFile('{"format":"cymal","version":1,"title":"A","audio":{"code":"s(\\"bd\\")"}}');
    expect(r.ok && r.song.audio.code).toBe('s("bd")');
    expect(r.ok && r.song.title).toBe('A');
  });

  test('a song.json from before format and version opens as audiovisual, version 1, every field kept on re-save', () => {
    const text = JSON.stringify({
      id: 'amaoto_note',
      title: '雨音ノート',
      genre: 'Lo-fi',
      metadata: { visualPreset: 'slush-wave' },
      audio: { code: 'x', reverbWet: 0.45 },
    });
    const r = parseSongFile(text);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.song.version).toBe(1);
    expect(r.song.format).toBe('audiovisual');
    // Cymal saving it keeps it an Audiovisual song
    const again = JSON.parse(serializeSongFile(songWith(r.song, { code: 'y' }, 'cymal')));
    expect(again).toEqual({
      format: 'audiovisual',
      version: SONG_FILE_VERSION,
      id: 'amaoto_note',
      title: '雨音ノート',
      genre: 'Lo-fi',
      metadata: { visualPreset: 'slush-wave' },
      audio: { code: 'y', reverbWet: 0.45 },
    });
  });

  test('refuses what is not a song, with a message', () => {
    for (const text of ['not json', '[1]', '"x"', '{"audio":{}}', '{"format":"other","audio":{"code":""}}', '{"format":"song","audio":{"code":""}}', '{"title":"t"}']) {
      const r = parseSongFile(text);
      expect(r.ok, text).toBe(false);
      expect(!r.ok && r.error.length).toBeGreaterThan(0);
    }
  });

  test('refuses a newer version, saying so', () => {
    const r = parseSongFile(`{"format":"cymal","version":${SONG_FILE_VERSION + 1},"audio":{"code":""}}`);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/newer/);
  });
});

describe('writing', () => {
  test('a new song has format, version, title and code, format first', () => {
    const text = serializeSongFile(songWith(null, { code: 'c', title: 'T' }, 'cymal'));
    expect(text.startsWith('{\n  "format": "cymal",\n  "version": 1,')).toBe(true);
    expect(text.endsWith('}\n')).toBe(true);
    expect(JSON.parse(text)).toEqual({ format: 'cymal', version: 1, title: 'T', audio: { code: 'c' } });
  });

  test('both formats open', () => {
    for (const format of ['cymal', 'audiovisual']) {
      const r = parseSongFile(JSON.stringify({ format, version: 1, audio: { code: 'c' } }));
      expect(r.ok && r.song.format).toBe(format);
    }
  });

  test('file names', () => {
    expect(songFileName('Night: Drive?')).toBe('Night- Drive-.json');
    expect(songFileName('a.json')).toBe('a.json');
    expect(songFileName('  ')).toBe('song.json');
    expect(songNameFromFileName('C:\\x\\Night Drive.json')).toBe('Night Drive');
    expect(songNameFromFileName('a.JSON')).toBe('a');
  });
});
