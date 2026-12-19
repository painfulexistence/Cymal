// The editor's shortcuts on each platform, with the platform mocked through `navigator`.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { editorShortcut, hasModKey, isApplePlatform, isTypingTarget, shortcutLabel, shortcutLetter } from './shortcuts';

const PLATFORMS = {
  mac: { platform: 'MacIntel' },
  iPad: { platform: 'iPad' },
  windows: { platform: 'Win32' },
  linux: { platform: 'Linux x86_64' },
  // Chromium's newer API wins over the frozen navigator.platform
  windowsUaData: { platform: '', userAgentData: { platform: 'Windows' } },
  macUaData: { platform: '', userAgentData: { platform: 'macOS' } },
} as const;

function on(name: keyof typeof PLATFORMS) {
  vi.stubGlobal('navigator', PLATFORMS[name]);
}

interface Keys {
  key: string;
  code?: string;
  ctrl?: boolean;
  meta?: boolean;
  shift?: boolean;
  alt?: boolean;
}
function press({ key, code, ctrl = false, meta = false, shift = false, alt = false }: Keys): KeyboardEvent {
  const letter = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key;
  return { key, code: code ?? letter, ctrlKey: ctrl, metaKey: meta, shiftKey: shift, altKey: alt } as KeyboardEvent;
}

afterEach(() => vi.unstubAllGlobals());

describe('platform', () => {
  it.each([
    ['mac', true],
    ['iPad', true],
    ['macUaData', true],
    ['windows', false],
    ['linux', false],
    ['windowsUaData', false],
  ] as const)('%s: Apple keyboard %s', (name, apple) => {
    on(name);
    expect(isApplePlatform()).toBe(apple);
  });
});

describe('the shortcut key', () => {
  it('is ⌘ on a Mac, not Ctrl (Ctrl+letter is a text command there)', () => {
    on('mac');
    expect(hasModKey(press({ key: 's', meta: true }))).toBe(true);
    expect(hasModKey(press({ key: 's', ctrl: true }))).toBe(false);
    expect(hasModKey(press({ key: 's', ctrl: true, meta: true }))).toBe(false);
  });

  it.each(['windows', 'linux'] as const)('is Ctrl on %s, not the Windows/Super key', (name) => {
    on(name);
    expect(hasModKey(press({ key: 's', ctrl: true }))).toBe(true);
    expect(hasModKey(press({ key: 's', meta: true }))).toBe(false);
  });

  it("never comes with Alt: Windows' AltGr sends Ctrl+Alt to type @, € and the like", () => {
    on('windows');
    expect(hasModKey(press({ key: 'z', ctrl: true, alt: true }))).toBe(false);
    expect(editorShortcut(press({ key: '@', code: 'KeyQ', ctrl: true, alt: true }))).toBeNull();
  });
});

describe('editorShortcut', () => {
  it('on a Mac: ⌘↵ ⌘S ⌘Z, and ⇧⌘Z or ⌘Y', () => {
    on('mac');
    expect(editorShortcut(press({ key: 'Enter', meta: true }))).toBe('update');
    expect(editorShortcut(press({ key: 's', meta: true }))).toBe('save');
    expect(editorShortcut(press({ key: 'z', meta: true }))).toBe('undo');
    // Shift turns the key into an upper-case Z
    expect(editorShortcut(press({ key: 'Z', meta: true, shift: true }))).toBe('redo');
    expect(editorShortcut(press({ key: 'y', meta: true }))).toBe('redo');
    expect(editorShortcut(press({ key: 'z', ctrl: true }))).toBeNull();
  });

  it.each(['windows', 'linux'] as const)('on %s: Ctrl+Enter, Ctrl+S, Ctrl+Z, and Ctrl+Shift+Z or Ctrl+Y', (name) => {
    on(name);
    expect(editorShortcut(press({ key: 'Enter', ctrl: true }))).toBe('update');
    expect(editorShortcut(press({ key: 's', ctrl: true }))).toBe('save');
    expect(editorShortcut(press({ key: 'z', ctrl: true }))).toBe('undo');
    expect(editorShortcut(press({ key: 'Z', ctrl: true, shift: true }))).toBe('redo');
    expect(editorShortcut(press({ key: 'y', ctrl: true }))).toBe('redo');
    expect(editorShortcut(press({ key: 'z', meta: true }))).toBeNull();
  });

  it('ignores plain keys and other combinations', () => {
    on('windows');
    expect(editorShortcut(press({ key: 'z' }))).toBeNull();
    expect(editorShortcut(press({ key: 'Enter' }))).toBeNull();
    expect(editorShortcut(press({ key: 'S', ctrl: true, shift: true }))).toBeNull();
    expect(editorShortcut(press({ key: 'Enter', ctrl: true, shift: true }))).toBeNull();
    expect(editorShortcut(press({ key: 'c', ctrl: true }))).toBeNull();
  });

  it('works on layouts without Latin letters, by the physical key', () => {
    on('windows');
    // Russian layout: the Z key types я, the S key types ы
    expect(editorShortcut(press({ key: 'я', code: 'KeyZ', ctrl: true }))).toBe('undo');
    expect(editorShortcut(press({ key: 'ы', code: 'KeyS', ctrl: true }))).toBe('save');
  });

  it('follows the letter on Latin layouts where keys move (AZERTY: Z where QWERTY has W)', () => {
    on('windows');
    expect(editorShortcut(press({ key: 'z', code: 'KeyW', ctrl: true }))).toBe('undo');
    expect(editorShortcut(press({ key: 'w', code: 'KeyZ', ctrl: true }))).toBeNull();
  });
});

describe('shortcutLetter', () => {
  it('is the typed letter, else the physical key', () => {
    expect(shortcutLetter(press({ key: 'V' }))).toBe('v');
    expect(shortcutLetter(press({ key: 'м', code: 'KeyV' }))).toBe('v');
    expect(shortcutLetter(press({ key: 'Enter' }))).toBeNull();
    expect(shortcutLetter(press({ key: '1', code: 'Digit1' }))).toBeNull();
  });
});

describe('shortcutLabel', () => {
  it('writes the Mac symbols on a Mac', () => {
    on('mac');
    expect(shortcutLabel('S')).toBe('⌘S');
    expect(shortcutLabel('Enter')).toBe('⌘↵');
    expect(shortcutLabel('z', { shift: true })).toBe('⇧⌘Z');
  });

  it.each(['windows', 'linux'] as const)('writes Ctrl+… on %s', (name) => {
    on(name);
    expect(shortcutLabel('S')).toBe('Ctrl+S');
    expect(shortcutLabel('Enter')).toBe('Ctrl+Enter');
    expect(shortcutLabel('z', { shift: true })).toBe('Ctrl+Shift+Z');
  });
});

describe('isTypingTarget', () => {
  const el = (tagName: string, extra: Record<string, unknown> = {}) => ({ tagName, isContentEditable: false, ...extra }) as unknown as EventTarget;
  it('is a text field, a select or editable content, not a slider or a button', () => {
    expect(isTypingTarget(el('INPUT', { type: 'text' }))).toBe(true);
    expect(isTypingTarget(el('TEXTAREA'))).toBe(true);
    expect(isTypingTarget(el('SELECT'))).toBe(true);
    expect(isTypingTarget(el('DIV', { isContentEditable: true }))).toBe(true);
    expect(isTypingTarget(el('INPUT', { type: 'range' }))).toBe(false);
    expect(isTypingTarget(el('BUTTON'))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});
