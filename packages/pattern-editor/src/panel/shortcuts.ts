/**
 * Keyboard shortcuts across platforms. "Mod" is ⌘ on Apple devices and Ctrl elsewhere (Windows, Linux,
 * ChromeOS), as CodeMirror's own `Mod-` keys are.
 */

/** An Apple keyboard: ⌘ is the shortcut key. */
export function isApplePlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform || navigator.platform || '';
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/**
 * Whether `e` holds the shortcut key and nothing that turns it into another key: ⌘ alone on Apple keyboards; Ctrl
 * alone elsewhere, without Alt (Windows' AltGr, which types characters such as @ and € on many layouts, sends
 * Ctrl+Alt). Shift is left to the caller.
 */
export function hasModKey(e: KeyboardEvent): boolean {
  if (e.altKey) return false;
  return isApplePlatform() ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
}

/**
 * The letter `e` was typed with, `a`–`z` lowercased: from the physical key (`e.code`) when the layout's own
 * character isn't a Latin letter (a Cyrillic or Greek layout, an IME), so single-letter shortcuts work there too.
 */
export function shortcutLetter(e: KeyboardEvent): string | null {
  const key = e.key.length === 1 ? e.key.toLowerCase() : '';
  if (/^[a-z]$/.test(key)) return key;
  const m = /^Key([A-Z])$/.exec(e.code);
  return m ? m[1]!.toLowerCase() : null;
}

/** A shortcut as the platform writes it, for tooltips: `⌘S` / `Ctrl+S`, `⇧⌘Z` / `Ctrl+Shift+Z`, `⌘↵` / `Ctrl+Enter`. */
export function shortcutLabel(key: string, { shift = false }: { shift?: boolean } = {}): string {
  if (isApplePlatform()) return `${shift ? '⇧' : ''}⌘${key === 'Enter' ? '↵' : key.toUpperCase()}`;
  return `Ctrl+${shift ? 'Shift+' : ''}${key === 'Enter' ? 'Enter' : key.toUpperCase()}`;
}

/** Typing goes to this element (a text field, a select, editable content), so a plain key is not a shortcut. */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  return el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'submit'].includes((el as HTMLInputElement).type);
}

export type EditorShortcut = 'update' | 'save' | 'undo' | 'redo';

/**
 * The editor action a key press asks for, or null: Mod+Enter updates, Mod+S saves, Mod+Z undoes, and Mod+Shift+Z
 * or Mod+Y redoes, the same on every platform.
 */
export function editorShortcut(e: KeyboardEvent): EditorShortcut | null {
  if (!hasModKey(e)) return null;
  if (e.key === 'Enter') return e.shiftKey ? null : 'update';
  const letter = shortcutLetter(e);
  if (letter === 's' && !e.shiftKey) return 'save';
  if (letter === 'z') return e.shiftKey ? 'redo' : 'undo';
  if (letter === 'y' && !e.shiftKey) return 'redo';
  return null;
}
