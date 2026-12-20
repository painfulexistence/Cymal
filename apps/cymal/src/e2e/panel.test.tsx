// The editor panel's layout, in the app as it runs in a browser: where the Export drawer's buttons are, and
// folding the panel away on a desktop.
import { songWith } from '@cymal/audio';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { PlaygroundView } from '../PlaygroundView';
import { writeAutosave } from '../songFiles';
import { STARTER_TRACKS } from '../starterTracks';
import { markTutorialDone } from '../tutorial';

const CODE = 'setcps(1)\n\ns("bd*4").gain(0.9)\n';

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', window.location.pathname);
});

/** The app at `width` by `height`, past the tutorial, with a song open as the last visit left it. */
async function open(width: number, height: number) {
  await page.viewport(width, height);
  markTutorialDone();
  writeAutosave({ starterId: STARTER_TRACKS[0]!.id, doc: { id: 'e2e', name: 'Short song', song: songWith(null, { code: CODE, title: 'Short song' }, 'cymal') }, code: CODE });
  host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0';
  document.body.append(host);
  root = createRoot(host);
  root.render(<PlaygroundView onBackHome={() => {}} />);
  await expect.element(page.getByRole('button', { name: 'Export' })).toBeVisible();
}

afterEach(() => {
  root.unmount();
  host.remove();
});

const box = (name: string) => page.getByRole('button', { name, exact: true }).element().getBoundingClientRect();

describe('the editor panel', () => {
  test.for([
    ['a desktop', 1280, 800],
    ['a phone', 390, 844],
  ] as const)("on %s the Export drawer's buttons are in a line of their own, Confirm last", async ([, width, height]) => {
    await open(width, height);
    await page.getByRole('button', { name: 'Export' }).click();
    await expect.element(page.getByRole('button', { name: 'Confirm' })).toBeVisible();
    const confirm = box('Confirm');
    const cancel = box('Cancel');
    expect(cancel.top).toBe(confirm.top);
    expect(cancel.right).toBeLessThan(confirm.left);
    const options = [...document.querySelectorAll('input[name="export-format"]')].map((input) => input.getBoundingClientRect());
    expect(options).toHaveLength(3);
    for (const option of options) expect(option.bottom).toBeLessThanOrEqual(confirm.top);
  });

  test('on a phone the song is picked from a menu in the header, and there is no dice', async () => {
    await open(390, 844);
    expect(page.getByRole('button', { name: 'Random starter' }).query()).toBeNull();
    const menu = page.getByRole('combobox', { name: 'Track' });
    await expect.element(menu).toBeVisible();
    const select = menu.element() as HTMLSelectElement;
    // the starters, and the song that is open (a file of the user's)
    expect([...select.options].map((o) => o.value)).toEqual([...STARTER_TRACKS.map((t) => t.id), 'file']);
    expect(select.selectedOptions[0]!.text).toBe('Short song');
    const other = STARTER_TRACKS[1]!;
    await menu.selectOptions(other.id);
    await expect.poll(() => select.value).toBe(other.id);
    await expect.poll(() => document.querySelector('.cm-content')!.textContent).toContain(other.code.split('\n').find((line) => line.trim().length > 8)!.trim());
  });

  test('on a desktop the panel folds to its header and back', async () => {
    await open(1280, 800);
    const code = () => document.querySelector<HTMLElement>('.cm-editor')!.getBoundingClientRect().height;
    expect(code()).toBeGreaterThan(100);
    await page.getByRole('button', { name: 'Collapse editor' }).click();
    await expect.poll(code).toBe(0);
    await expect.element(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
    await expect.element(page.getByRole('button', { name: 'Export' })).toBeVisible();
    await page.getByRole('button', { name: 'Expand editor' }).click();
    await expect.poll(code).toBeGreaterThan(100);
  });
});
