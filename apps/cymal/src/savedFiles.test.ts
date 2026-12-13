import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFile, deleteFile, listFiles, loadRecovery, updateFile, writeRecovery } from './savedFiles';

class MemoryStorage {
  private map = new Map<string, string>();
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

beforeEach(() => {
  vi.stubGlobal('window', { localStorage: new MemoryStorage() });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('saved files', () => {
  it('lists files newest first and ignores other keys', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    const a = createFile('a', 's("bd")', 'neon');
    vi.setSystemTime(2000);
    createFile('b', 's("sd")', 'neon');
    window.localStorage.setItem('cymal:tutorial-done', '1');
    vi.setSystemTime(3000);
    updateFile(a, 's("hh")');
    expect(listFiles().map((f) => f.name)).toEqual(['a', 'b']);
    expect(listFiles()[0]!.code).toBe('s("hh")');
  });

  it('deletes a file and its recovery copy', () => {
    const a = createFile('a', 'x', 'neon');
    const b = createFile('b', 'y', 'neon');
    writeRecovery(a.id, 'x2');
    deleteFile(b.id);
    expect(loadRecovery()?.fileId).toBe(a.id);
    deleteFile(a.id);
    expect(listFiles()).toEqual([]);
    expect(loadRecovery()).toBeNull();
  });
});
