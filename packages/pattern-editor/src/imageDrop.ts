import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

/**
 * An image file dropped on the editor becomes a line of the script, `s0.initImage('data:image/...')`,
 * so the script carries its picture along (the long text is shown folded, see dataUrls.ts). The image
 * is made smaller first: a photo as it comes from a camera would be megabytes of text, more than a
 * browser lets an app keep (a GIF is kept as it is, so that it still moves). Dropped on the line of a source that has a picture, it replaces that one;
 * anywhere else it takes the next free source of `s0` to `s3`.
 *
 * Videos are not put into a script: a few seconds are already megabytes. They are given by address,
 * `s0.initVideo('https://...')`.
 */

/** The longer side of a dropped image, in pixels, after it is made smaller. */
export const DROP_MAX_SIDE = 1024;
/** A file up to this size that needs no shrinking is kept as it is (its format too). */
const KEEP_BYTES = 300 * 1024;
/**
 * A GIF is always kept as it is: drawn smaller it would be one still picture. So a larger one than
 * this is refused, and given by its address instead.
 */
export const GIF_MAX_BYTES = 1024 * 1024;
const QUALITY = 0.85;

const SOURCES = ['s0', 's1', 's2', 's3'];
/** `s0.initImage('...')` or `s0.initVideo("...")`: the whole call. */
const GIVEN = /\b(s[0-3])\.init(?:Image|Video)\s*\(\s*(['"`])(?:(?!\2).)*\2\s*\)/g;
/** Any `s0.init...(`: the source is taken, whatever it holds. */
const TAKEN = /\b(s[0-3])\.init[A-Za-z]*\s*\(/g;

export interface DroppedImagePlace {
  from: number;
  to: number;
  insert: string;
  /** The source that holds the image now. */
  source: string;
}

/** The size that fits within `max` on both sides, in the same proportions; never larger than the image. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** The source the line at `pos` gives a picture to (`s1.initImage(...)` is on it), if any. */
export function sourceOnLine(doc: string, pos: number): string | undefined {
  const from = doc.lastIndexOf('\n', pos - 1) + 1;
  const end = doc.indexOf('\n', pos);
  return /^\s*(s[0-3])\.init(?:Image|Video)\s*\(/.exec(doc.slice(from, end === -1 ? doc.length : end))?.[1];
}

/**
 * The edit that puts the image `url` into `doc`: in place of the picture of the source `replace`,
 * or as a new line on the first free source, after the lines of the other sources (the first line
 * when there are none). `null` when `s0` to `s3` are all taken.
 */
export function placeDroppedImage(doc: string, url: string, replace?: string): DroppedImagePlace | null {
  if (replace) {
    for (const m of doc.matchAll(GIVEN)) {
      if (m[1] === replace) return { from: m.index, to: m.index + m[0].length, insert: `${replace}.initImage('${url}')`, source: replace };
    }
  }
  const taken = new Set<string>();
  let after = -1;
  for (const m of doc.matchAll(TAKEN)) {
    taken.add(m[1]);
    after = m.index;
  }
  const source = SOURCES.find((name) => !taken.has(name));
  if (!source) return null;
  const line = `${source}.initImage('${url}')`;
  if (after === -1) return { from: 0, to: 0, insert: `${line}\n`, source };
  const end = doc.indexOf('\n', after);
  const at = end === -1 ? doc.length : end;
  return { from: at, to: at, insert: `\n${line}`, source };
}

/** Why a dropped file cannot become a picture of the code, in words for the person; `null` when it can. */
export function droppedFileRefusal(file: { name: string; type: string; size: number }): string | null {
  if (file.type.startsWith('video/')) return "A video is not put into the code: give its address, s0.initVideo('https://…').";
  if (!file.type.startsWith('image/')) return `${file.name} is not an image.`;
  if (file.type === 'image/gif' && file.size > GIF_MAX_BYTES) {
    return `${file.name} is too large a GIF to put into the code (over 1 MB): give its address, s0.initImage('https://…').`;
  }
  return null;
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function hasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  const { data } = ctx.getImageData(0, 0, width, height);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  return false;
}

/**
 * The image as a `data:` URL, its longer side at most `maxSide` pixels: WebP, or where the browser
 * cannot write that, JPEG (PNG when the image is see-through). A small file that needs no shrinking
 * is kept as it is, and so is a GIF, which may be animated.
 */
export async function shrinkImage(file: File, maxSide = DROP_MAX_SIDE): Promise<string> {
  // drawn on a canvas a GIF would stop moving
  if (file.type === 'image/gif') return readAsDataUrl(file);
  const address = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    // an SVG may have no size of its own
    const { width, height } = fitWithin(image.naturalWidth || maxSide, image.naturalHeight || maxSide, maxSide);
    if (width === image.naturalWidth && file.size <= KEEP_BYTES) return await readAsDataUrl(file);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser gave no canvas to draw the image on.');
    ctx.drawImage(image, 0, 0, width, height);
    const webp = canvas.toDataURL('image/webp', QUALITY);
    // a browser that cannot write WebP answers with a PNG
    if (webp.startsWith('data:image/webp')) return webp;
    return hasTransparency(ctx, width, height) ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', QUALITY);
  } finally {
    URL.revokeObjectURL(address);
  }
}

export interface ImageDropOptions {
  /** Turns a dropped image file into the url the script keeps. `shrinkImage` unless given. */
  encode?: (file: File) => Promise<string>;
  /** Told what was dropped and could not be used, in words for the person. A console warning unless given. */
  onError?: (message: string) => void;
}

async function dropFiles(view: EditorView, files: File[], onLine: string | undefined, options: ImageDropOptions): Promise<void> {
  const encode = options.encode ?? shrinkImage;
  const fail = options.onError ?? ((message: string) => console.warn(`[pattern-editor] ${message}`));
  let replace = onLine;
  for (const file of files) {
    const refusal = droppedFileRefusal(file);
    if (refusal) {
      fail(refusal);
      continue;
    }
    let url: string;
    try {
      url = await encode(file);
    } catch {
      fail(`${file.name} could not be read as an image.`);
      continue;
    }
    // the editor may be gone, and the code may have changed, while the image was read
    if (!view.dom.isConnected) return;
    const place = placeDroppedImage(view.state.doc.toString(), url, replace);
    replace = undefined;
    if (!place) {
      fail('s0 to s3 all hold a picture: drop the image on the line of the one to replace.');
      return;
    }
    const { from, to, insert } = place;
    view.dispatch({ changes: { from, to, insert }, userEvent: 'input.drop', scrollIntoView: true, selection: { anchor: from + insert.length } });
  }
}

/** Image files dropped on the editor become `s0.initImage(...)` lines. Dragged text stays CodeMirror's own. */
export function imageDrop(options: ImageDropOptions = {}): Extension {
  return EditorView.domEventHandlers({
    drop(event, view) {
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length === 0) return false;
      event.preventDefault();
      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
      const onLine = pos === null ? undefined : sourceOnLine(view.state.doc.toString(), pos);
      void dropFiles(view, files, onLine, options);
      return true;
    },
  });
}
