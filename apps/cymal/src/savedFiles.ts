/**
 * The user's own files, kept in this browser's localStorage. Starters are read-only templates and
 * are never stored: saving while on a starter creates a new file, saving a file overwrites it.
 */

export interface SavedFile {
  id: string;
  name: string;
  code: string;
  /** The starter this file was created from (supplies its default BPM). */
  starterId: string;
  createdAt: number;
  updatedAt: number;
}

const FILE_PREFIX = 'cymal:file:';
const RECOVERY_KEY = 'cymal:recovery';

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // Access can throw when storage is disabled (some private modes, blocked cookies)
    return null;
  }
}

function requireStorage(): Storage {
  const store = storage();
  if (!store) throw new Error('Browser storage is unavailable');
  return store;
}

function newFileId(): string {
  return `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function loadFile(id: string): SavedFile | null {
  const raw = storage()?.getItem(FILE_PREFIX + id);
  if (!raw) return null;
  try {
    const f = JSON.parse(raw) as Partial<SavedFile>;
    if (typeof f.name !== 'string' || typeof f.code !== 'string' || typeof f.starterId !== 'string') return null;
    return {
      id,
      name: f.name,
      code: f.code,
      starterId: f.starterId,
      createdAt: Number(f.createdAt) || 0,
      updatedAt: Number(f.updatedAt) || 0,
    };
  } catch {
    return null;
  }
}

/** Create a new file. Throws if the browser refuses to store it (storage disabled or full). */
export function createFile(name: string, code: string, starterId: string): SavedFile {
  const now = Date.now();
  const file: SavedFile = { id: newFileId(), name, code, starterId, createdAt: now, updatedAt: now };
  requireStorage().setItem(FILE_PREFIX + file.id, JSON.stringify(file));
  return file;
}

/** Overwrite a file's code. Throws if the browser refuses to store it. */
export function updateFile(file: SavedFile, code: string): SavedFile {
  const next: SavedFile = { ...file, code, updatedAt: Date.now() };
  requireStorage().setItem(FILE_PREFIX + file.id, JSON.stringify(next));
  return next;
}

/**
 * Recovery copy: unsaved edits to a file, written continuously while typing, so they survive what
 * no prompt can catch (a mobile browser discarding the tab in the background, a crash, iOS Safari
 * ignoring beforeunload). Starters are not backed up. One slot; cleared once the edits are saved
 * or discarded.
 */
export interface RecoveryCopy {
  fileId: string;
  code: string;
  at: number;
}

export function loadRecovery(): RecoveryCopy | null {
  const raw = storage()?.getItem(RECOVERY_KEY);
  if (!raw) return null;
  try {
    const r = JSON.parse(raw) as Partial<RecoveryCopy>;
    return typeof r.fileId === 'string' && typeof r.code === 'string'
      ? { fileId: r.fileId, code: r.code, at: Number(r.at) || 0 }
      : null;
  } catch {
    return null;
  }
}

export function writeRecovery(fileId: string, code: string): void {
  try {
    storage()?.setItem(RECOVERY_KEY, JSON.stringify({ fileId, code, at: Date.now() } satisfies RecoveryCopy));
  } catch {
    // Best effort: storage full or disabled
  }
}

export function clearRecovery(): void {
  try {
    storage()?.removeItem(RECOVERY_KEY);
  } catch {
    // ignore
  }
}
