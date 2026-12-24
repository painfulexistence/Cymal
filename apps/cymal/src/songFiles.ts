/**
 * Songs live in files the user keeps: Save writes `<name>.json` (the song file format of `@cymal/audio`),
 * Open reads one. The browser keeps only an autosave, so the next visit opens where the last one left off;
 * Safari clears a site's storage after a week without use, so it is never the only copy of anything.
 *
 * Before files, songs were kept in localStorage (`cymal:file:*`, with a recovery copy in `cymal:recovery`).
 * Those are read here once more so the user can save them as files, then removed when the user says so.
 */
import { parseSongFile, serializeSongFile, songFileName, songNameFromFileName, type SongFile } from '@cymal/audio';
import { i18n } from './i18n';

// ─── Storage ────────────────────────────────────────────────────────────────

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // Access can throw when storage is disabled (some private modes, blocked cookies)
    return null;
  }
}

// ─── Autosave ───────────────────────────────────────────────────────────────

const AUTOSAVE_KEY = 'cymal:autosave';

/** A song file open in the editor. `id` is per opening: it finds the file's handle again after a reload. */
export interface OpenSong {
  id: string;
  /** Shown in the track select, and the name Save suggests. */
  name: string;
  /** The file as last saved or opened (its `audio.code` is the saved code). */
  song: SongFile;
}

/** What the editor held last: a song file or a starter, and the editor text (saved or not). */
export interface Autosave {
  starterId: string;
  doc: OpenSong | null;
  code: string;
  at: number;
}

export function newSongId(): string {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function loadAutosave(): Autosave | null {
  const raw = storage()?.getItem(AUTOSAVE_KEY);
  if (!raw) return null;
  try {
    const a = JSON.parse(raw) as Partial<Autosave> & { doc?: Partial<OpenSong> | null };
    if (typeof a.starterId !== 'string' || typeof a.code !== 'string') return null;
    let doc: OpenSong | null = null;
    if (a.doc) {
      const parsed = parseSongFile(JSON.stringify(a.doc.song ?? null));
      if (!parsed.ok || typeof a.doc.id !== 'string' || typeof a.doc.name !== 'string') return null;
      doc = { id: a.doc.id, name: a.doc.name, song: parsed.song };
    }
    return { starterId: a.starterId, doc, code: a.code, at: Number(a.at) || 0 };
  } catch {
    return null;
  }
}

/** Best effort: storage may be full or disabled. */
export function writeAutosave(state: Omit<Autosave, 'at'>): void {
  try {
    storage()?.setItem(AUTOSAVE_KEY, JSON.stringify({ ...state, at: Date.now() } satisfies Autosave));
  } catch {
    // ignore
  }
}

export function clearAutosave(): void {
  try {
    storage()?.removeItem(AUTOSAVE_KEY);
  } catch {
    // ignore
  }
}

// ─── Songs kept in the browser before files ─────────────────────────────────

const LEGACY_FILE_PREFIX = 'cymal:file:';
const LEGACY_RECOVERY_KEY = 'cymal:recovery';

export interface LegacyFile {
  id: string;
  name: string;
  /** The newest code: the unsaved edits of the recovery copy when it had any. */
  code: string;
  /** The code had unsaved edits (from the recovery copy). */
  recovered: boolean;
  updatedAt: number;
}

/** The songs saved in this browser before files, newest first. */
export function listLegacyFiles(): LegacyFile[] {
  const store = storage();
  if (!store) return [];
  let recovery: { fileId?: unknown; code?: unknown } | null = null;
  try {
    recovery = JSON.parse(store.getItem(LEGACY_RECOVERY_KEY) ?? 'null');
  } catch {
    recovery = null;
  }
  const files: LegacyFile[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key?.startsWith(LEGACY_FILE_PREFIX)) continue;
    try {
      const f = JSON.parse(store.getItem(key) ?? '') as { name?: unknown; code?: unknown; updatedAt?: unknown };
      if (typeof f.name !== 'string' || typeof f.code !== 'string') continue;
      const id = key.slice(LEGACY_FILE_PREFIX.length);
      const edited = recovery?.fileId === id && typeof recovery.code === 'string' && recovery.code !== f.code;
      files.push({
        id,
        name: f.name,
        code: edited ? (recovery!.code as string) : f.code,
        recovered: edited,
        updatedAt: Number(f.updatedAt) || 0,
      });
    } catch {
      // not one of ours
    }
  }
  return files.sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Removes the songs saved in this browser before files, and their recovery copy. */
export function removeLegacyFiles(): void {
  const store = storage();
  if (!store) return;
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key?.startsWith(LEGACY_FILE_PREFIX)) keys.push(key);
  }
  for (const key of keys) store.removeItem(key);
  store.removeItem(LEGACY_RECOVERY_KEY);
}

// ─── Files ──────────────────────────────────────────────────────────────────

/** The parts of the File System Access API used here (desktop Chrome and Edge). */
export interface SongFileHandle {
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: Blob | string): Promise<void>; close(): Promise<void> }>;
  queryPermission?(opts: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission?(opts: { mode: 'readwrite' }): Promise<PermissionState>;
  remove?(): Promise<void>;
}

/** The file type the browser's pickers offer, named in Cymal's language. */
const pickerTypes = () => [{ description: i18n.t('errors.pickerSong'), accept: { 'application/json': ['.json'] as string[] } }];
type PickerTypes = ReturnType<typeof pickerTypes>;

type PickerWindow = Window & {
  showSaveFilePicker?: (opts: { suggestedName: string; types: PickerTypes }) => Promise<SongFileHandle>;
  showOpenFilePicker?: (opts: { types: PickerTypes; multiple?: boolean }) => Promise<SongFileHandle[]>;
};

function pickerWindow(): PickerWindow | null {
  return typeof window === 'undefined' ? null : (window as PickerWindow);
}

/** Save and Open can pick a file and write back to it (desktop Chrome and Edge); elsewhere Save downloads. */
export function canPickFiles(): boolean {
  const w = pickerWindow();
  return !!w?.showSaveFilePicker && !!w.showOpenFilePicker;
}

function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

/**
 * Asks where to save. Call it first thing in the click handler: the picker needs the click's user
 * activation. `null` when the user cancelled.
 */
export async function pickSaveTarget(name: string): Promise<SongFileHandle | null> {
  const picker = pickerWindow()?.showSaveFilePicker;
  if (!picker) throw new Error(i18n.t('errors.cannotPickSave'));
  try {
    return await picker({ suggestedName: songFileName(name), types: pickerTypes() });
  } catch (err) {
    if (isAbort(err)) return null;
    throw err;
  }
}

/** Whether the page may write to the file now, without the browser asking (no user activation needed). */
export async function canWriteNow(handle: SongFileHandle): Promise<boolean> {
  try {
    return (await handle.queryPermission?.({ mode: 'readwrite' })) === 'granted';
  } catch {
    return false;
  }
}

/** Whether the page may write to a file it saved to before (after a reload the browser asks again). */
export async function mayWrite(handle: SongFileHandle): Promise<boolean> {
  try {
    if ((await handle.queryPermission?.({ mode: 'readwrite' })) === 'granted') return true;
    return (await handle.requestPermission?.({ mode: 'readwrite' })) === 'granted';
  } catch {
    return false;
  }
}

export async function writeSong(handle: SongFileHandle, song: SongFile): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(new Blob([serializeSongFile(song)], { type: 'application/json' }));
  await writable.close();
}

/** Saves a song as a download (`<name>.json`), where a file can't be picked. */
export function downloadSong(song: SongFile, name: string): string {
  const fileName = songFileName(name);
  const url = URL.createObjectURL(new Blob([serializeSongFile(song)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return fileName;
}

export type OpenedSong = { ok: true; name: string; song: SongFile; handle: SongFileHandle | null } | { ok: false; error: string };

/** Reads a picked or chosen file. */
export async function readSongFile(file: File, handle: SongFileHandle | null = null): Promise<OpenedSong> {
  const parsed = parseSongFile(await file.text());
  if (!parsed.ok) return { ok: false, error: `${file.name}: ${parsed.error}` };
  return { ok: true, name: songNameFromFileName(file.name), song: parsed.song, handle };
}

/** Opens the system's file picker for a song (desktop Chrome and Edge). `null` when cancelled. */
export async function pickSongToOpen(): Promise<OpenedSong | null> {
  const picker = pickerWindow()?.showOpenFilePicker;
  if (!picker) throw new Error(i18n.t('errors.cannotPickOpen'));
  let handle: SongFileHandle;
  try {
    [handle] = (await picker({ types: pickerTypes(), multiple: false })) as [SongFileHandle];
  } catch (err) {
    if (isAbort(err)) return null;
    throw err;
  }
  return readSongFile(await handle.getFile(), handle);
}

// ─── Remembering the file a song came from (IndexedDB: handles can't go in localStorage) ──

const DB_NAME = 'cymal';
const HANDLE_STORE = 'handles';

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(HANDLE_STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/** Keeps one handle: the file the open song is saved in. Best effort. */
export async function rememberHandle(id: string, handle: SongFileHandle | null): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(HANDLE_STORE, 'readwrite');
    const store = tx.objectStore(HANDLE_STORE);
    store.clear();
    if (handle) store.put(handle, id);
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore
  } finally {
    db.close();
  }
}

export async function recallHandle(id: string): Promise<SongFileHandle | null> {
  const db = await openDb();
  if (!db) return null;
  try {
    return await new Promise<SongFileHandle | null>((resolve) => {
      const req = db.transaction(HANDLE_STORE, 'readonly').objectStore(HANDLE_STORE).get(id);
      req.onsuccess = () => resolve((req.result as SongFileHandle | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}
