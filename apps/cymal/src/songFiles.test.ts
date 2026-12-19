import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { songWith } from '@cymal/audio';
import { clearAutosave, listLegacyFiles, loadAutosave, removeLegacyFiles, writeAutosave } from './songFiles';

class MemoryStorage {
  map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

let store: MemoryStorage;
beforeEach(() => {
  store = new MemoryStorage();
  vi.stubGlobal('window', { localStorage: store });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('autosave', () => {
  it('keeps a starter edit and restores it', () => {
    writeAutosave({ starterId: 'rain', doc: null, code: 'note("c")' });
    expect(loadAutosave()).toMatchObject({ starterId: 'rain', doc: null, code: 'note("c")' });
  });

  it('keeps the open song file whole, unknown fields included', () => {
    const song = { ...songWith(null, { code: 's("bd")', title: 'Beat' }, 'cymal'), visual: { scene: 'x' } };
    writeAutosave({ starterId: 'rain', doc: { id: 'a1', name: 'Beat', song }, code: 's("bd sd")' });
    const back = loadAutosave();
    expect(back?.doc?.song).toEqual(song);
    expect(back?.code).toBe('s("bd sd")');
  });

  it('ignores a broken autosave and clears it', () => {
    store.setItem('cymal:autosave', '{oops');
    expect(loadAutosave()).toBeNull();
    writeAutosave({ starterId: 'rain', doc: null, code: 'x' });
    clearAutosave();
    expect(loadAutosave()).toBeNull();
  });
});

describe('songs kept in the browser before files', () => {
  it('lists them newest first, with unsaved edits from the recovery copy', () => {
    store.setItem('cymal:file:old', JSON.stringify({ name: 'Old', code: 'a', updatedAt: 1 }));
    store.setItem('cymal:file:new', JSON.stringify({ name: 'New', code: 'b', updatedAt: 2 }));
    store.setItem('cymal:recovery', JSON.stringify({ fileId: 'old', code: 'a2', at: 3 }));
    store.setItem('cymal:file:bad', 'nope');
    const files = listLegacyFiles();
    expect(files.map((f) => [f.name, f.code, f.recovered])).toEqual([
      ['New', 'b', false],
      ['Old', 'a2', true],
    ]);
  });

  it('removes only them', () => {
    store.setItem('cymal:file:x', JSON.stringify({ name: 'X', code: 'a', updatedAt: 1 }));
    store.setItem('cymal:recovery', JSON.stringify({ fileId: 'x', code: 'b', at: 2 }));
    store.setItem('cymal:tutorial-done', '1');
    removeLegacyFiles();
    expect(listLegacyFiles()).toEqual([]);
    expect([...store.map.keys()]).toEqual(['cymal:tutorial-done']);
  });
});
