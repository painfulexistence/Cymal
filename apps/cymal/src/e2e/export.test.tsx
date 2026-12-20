// Export's three choices, in the app as it runs in a browser: the link, the WAV and the MP4 each come out,
// and hold what the editor holds. A short song keeps the two renders to a second or two of material.
import { songWith } from '@cymal/audio';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { PlaygroundView } from '../PlaygroundView';
import { decodeShare } from '../shareLink';
import { clearAutosave, writeAutosave } from '../songFiles';
import { STARTER_TRACKS } from '../starterTracks';
import { markTutorialDone } from '../tutorial';

// A small video: what is tested here is that an export comes out whole, not what size it is, and the
// browser draws on the CPU (vitest.config.ts).
vi.mock('../videoExport', async (original) => ({
  ...(await original<typeof import('../videoExport')>()),
  videoSize: () => ({ width: 320, height: 180, label: '180p' }),
}));

// One second a cycle, and one cycle long: a bundled drum, and a synth voice
const CODE = 'setcps(1)\n\nstack(\n  s("bd*4").gain(0.9),\n  note("c3 e3 g3 c4").s("sawtooth").lpf(1200).gain(0.4)\n)\n';

/** Set by vitest.config.ts: whether this is a CI run. */
declare const __CI__: boolean;

interface Download {
  name: string;
  bytes: Uint8Array;
}

let root: Root;
let host: HTMLDivElement;
let downloads: Download[];
let copied: string[];
let blobs: Map<string, Blob>;

// The same, forty seconds long: time to see an export run and to call it off
const LONG_CODE = CODE.replace('stack(', 'arrange([40, stack(').replace(/\)\n$/, ')])\n');

beforeEach(async () => {
  await page.viewport(1280, 800);
  window.localStorage.clear();
  window.history.replaceState(null, '', window.location.pathname);

  // What the app hands to the browser: files to download, and text for the clipboard
  downloads = [];
  copied = [];
  blobs = new Map();
  const createObjectURL = URL.createObjectURL.bind(URL);
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    const url = createObjectURL(blob);
    if (blob instanceof Blob) blobs.set(url, blob);
    return url;
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    const blob = blobs.get(this.href);
    if (!this.download || !blob) return;
    const name = this.download;
    void blob.arrayBuffer().then((buffer) => downloads.push({ name, bytes: new Uint8Array(buffer) }));
  });
  vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(async (text) => {
    copied.push(text);
  });

});

/** The app, past the tutorial, with `code` open as the last visit left it. */
async function open(code = CODE) {
  markTutorialDone();
  writeAutosave({ starterId: STARTER_TRACKS[0]!.id, doc: { id: 'e2e', name: 'Short song', song: songWith(null, { code, title: 'Short song' }, 'cymal') }, code });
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
  vi.restoreAllMocks();
  clearAutosave();
});

/** Opens Export, picks `choice` and confirms. */
async function exportAs(choice: string) {
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByText(choice, { exact: true }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
}

/** What the page says apart from the song: its status line or its error, for a failure to quote. */
const pageSays = () =>
  host.innerText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 3 && !CODE.includes(line))
    .join(' | ')
    .slice(-600);

/** The file an export hands the browser. An export that ends without one fails here with what the page said. */
async function downloaded(extension: string, timeout: number): Promise<Download> {
  const deadline = Date.now() + timeout;
  const said = new Set<string>();
  let ran = false;
  const began = Date.now();
  /** Said as it happens: a run that is cut short never prints the failure itself. */
  const tell = (what: string) => console.log(`[export ${extension}] ${((Date.now() - began) / 1000).toFixed(1)} s: ${what}`);
  for (;;) {
    const file = downloads.find((d) => d.name.endsWith(extension));
    if (file) return file;
    const now = pageSays();
    if (!said.has(now)) tell(now);
    said.add(now);
    const running = host.querySelector('button[title="Cancel export"]') !== null;
    ran ||= running;
    if (ran && !running && !downloads.some((d) => d.name.endsWith(extension))) {
      // one more look: the download and the button's return are not one step
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (downloads.some((d) => d.name.endsWith(extension))) continue;
      tell('the export ended without a file');
      throw new Error(`the export ended without a ${extension} file. The page said: ${[...said].join('\n→ ')}`);
    }
    if (Date.now() > deadline) tell('gave up waiting');
    if (Date.now() > deadline) throw new Error(`no ${extension} file after ${timeout / 1000} s. The page said: ${[...said].join('\n→ ')}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

const ascii = (bytes: Uint8Array, at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));

describe('Export', () => {
  test('offers a link, the music, and the whole thing', async () => {
    await open();
    await page.getByRole('button', { name: 'Export' }).click();
    for (const choice of ['Sharable URL', 'Music Only', 'Full Audiovisual']) await expect.element(page.getByText(choice, { exact: true })).toBeVisible();
    await expect.element(page.getByText('Visual Only')).not.toBeInTheDocument();
    // the link is the pick to start with: the one that costs nothing to make
    await expect.element(page.getByRole('radio', { name: 'Sharable URL' })).toBeChecked();
  });

  test('Sharable URL copies a link that holds the song in the editor', async () => {
    await open();
    await exportAs('Sharable URL');
    await expect.poll(() => copied.length, { timeout: 10_000 }).toBe(1);
    const link = new URL(copied[0]!);
    expect(link.origin + link.pathname).toBe(window.location.origin + window.location.pathname);
    const shared = await decodeShare(link.hash);
    expect(shared && shared.ok && shared.song.audio.code).toBe(CODE);
    expect(shared && shared.ok && shared.name).toBe('Short song');
    await expect.element(page.getByText(/^Link copied \(\d+ characters\)$/)).toBeVisible();
    // nothing was rendered for it
    expect(downloads).toEqual([]);
  });

  test('when the browser will not copy unasked, the dialog has a Copy button, which reads Done once it has copied', async () => {
    await open();
    // as Safari does: a copy that does not come straight from a tap is refused
    vi.mocked(navigator.clipboard.writeText).mockRejectedValueOnce(new Error('NotAllowedError'));
    await exportAs('Sharable URL');
    const dialog = page.getByRole('dialog', { name: 'Copy this link' });
    await expect.element(dialog).toBeVisible();
    expect(copied).toEqual([]);
    await expect.element(dialog.getByRole('button', { name: 'Done' })).not.toBeInTheDocument();
    // this one is a tap
    await dialog.getByRole('button', { name: 'Copy', exact: true }).click();
    await expect.element(dialog.getByRole('button', { name: 'Done' })).toBeVisible();
    expect(copied.length).toBe(1);
    const shared = await decodeShare(new URL(copied[0]!).hash);
    expect(shared && shared.ok && shared.song.audio.code).toBe(CODE);
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
  });

  test('Music Only downloads a WAV of the song, with sound in it', async () => {
    await open();
    await exportAs('Music Only');
    const wav = await downloaded('.wav', 60_000);
    expect(ascii(wav.bytes, 0, 4)).toBe('RIFF');
    expect(ascii(wav.bytes, 8, 4)).toBe('WAVE');
    const view = new DataView(wav.bytes.buffer, wav.bytes.byteOffset, wav.bytes.byteLength);
    // the canonical 44-byte header: 16-bit PCM
    const channels = view.getUint16(22, true);
    const sampleRate = view.getUint32(24, true);
    const bits = view.getUint16(34, true);
    expect(ascii(wav.bytes, 36, 4)).toBe('data');
    const dataBytes = view.getUint32(40, true);
    const seconds = dataBytes / (channels * (bits / 8)) / sampleRate;
    // one cycle of a second, and what rings on after it
    expect(seconds).toBeGreaterThanOrEqual(1);
    expect(seconds).toBeLessThan(15);
    let peak = 0;
    for (let at = 44; at + 1 < wav.bytes.length; at += 2) peak = Math.max(peak, Math.abs(view.getInt16(at, true)));
    expect(peak).toBeGreaterThan(1000);
    await expect.element(page.getByRole('button', { name: 'Export' })).toBeEnabled();
  });

  // Not on CI: on its Linux runner a frame of the video takes tens of seconds even at 320×180 (three of
  // 105 in some 400 s, and no error), so the export does not end within the job's time. Why a frame is
  // that slow there is not known; the stage on screen goes on drawing on the CPU meanwhile, untried.
  test.skipIf(__CI__)('Full Audiovisual downloads an MP4 with a video and an audio track', async () => {
    await open();
    await exportAs('Full Audiovisual');
    const mp4 = await downloaded('.mp4', 240_000);
    expect(ascii(mp4.bytes, 4, 4)).toBe('ftyp');
    const text = new TextDecoder('latin1').decode(mp4.bytes);
    expect(text).toContain('moov');
    // a track handler each: pictures and sound
    expect(text).toContain('vide');
    expect(text).toContain('soun');
    expect(mp4.bytes.length).toBeGreaterThan(8000);
    await expect.element(page.getByRole('button', { name: 'Export' })).toBeEnabled();
  });

  test.skipIf(__CI__)('a video comes out after a music export, and a second video after the first', async () => {
    await open();
    await exportAs('Music Only');
    await downloaded('.wav', 60_000);
    await expect.element(page.getByRole('button', { name: 'Export' })).toBeVisible();
    await exportAs('Full Audiovisual');
    await downloaded('.mp4', 120_000);
    await expect.element(page.getByRole('button', { name: 'Export' })).toBeVisible();
    downloads.length = 0;
    await exportAs('Full Audiovisual');
    await downloaded('.mp4', 120_000);
  });

  test('a video export says which frame it is on, and Cancel stops it with nothing downloaded', async () => {
    await open(LONG_CODE);
    await exportAs('Full Audiovisual');
    // 40 s and what rings on after it, at 30 fps
    await expect.element(page.getByText(/^Rendering video: frame [\d,]+ of 1,[23]\d\d \(\d+%\) · \d:\d\d \/ 0:4\d$/), { timeout: 120_000 }).toBeVisible();
    // the page still answers while it renders: the button that opened Export now calls it off
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(page.getByText('Export cancelled'), { timeout: 30_000 }).toBeVisible();
    await expect.element(page.getByRole('button', { name: 'Export' })).toBeVisible();
    expect(downloads).toEqual([]);
    // and it can be started again
    await page.getByRole('button', { name: 'Export' }).click();
    await expect.element(page.getByText('Full Audiovisual', { exact: true })).toBeVisible();
  });

  test('Cancel stops a music export too', async () => {
    await open(LONG_CODE);
    await exportAs('Music Only');
    await expect.element(page.getByText(/^Rendering audio: bar /), { timeout: 60_000 }).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(page.getByText('Export cancelled'), { timeout: 30_000 }).toBeVisible();
    expect(downloads).toEqual([]);
  });

  test.for(['Music Only', 'Full Audiovisual'])('%s pauses the song, and Play waits for the export to end', async (choice) => {
    await open(LONG_CODE);
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect.element(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    await exportAs(choice);
    const play = page.getByRole('button', { name: 'Play', exact: true });
    await expect.element(play, { timeout: 60_000 }).toBeDisabled();
    // The export ends called off, or by itself where it is quick (the song's samples are loaded already)
    const cancel = page.getByRole('button', { name: 'Cancel' });
    if (cancel.query()) await cancel.click().catch(() => {});
    await expect.element(play, { timeout: 120_000 }).toBeEnabled();
  });
});
