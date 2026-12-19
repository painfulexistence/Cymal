import { describe, expect, it } from 'vitest';
import { droppedFileRefusal, fitWithin, GIF_MAX_BYTES, placeDroppedImage, sourceOnLine } from './imageDrop';

const URL = 'data:image/webp;base64,AAAA';

function drop(doc: string, replace?: string): string | null {
  const change = placeDroppedImage(doc, URL, replace);
  return change && doc.slice(0, change.from) + change.insert + doc.slice(change.to);
}

describe('where a dropped image goes in the code', () => {
  it('becomes the first line, on s0, when the code has no source yet', () => {
    expect(drop('osc(10).out()')).toBe(`s0.initImage('${URL}')\nosc(10).out()`);
    expect(drop('')).toBe(`s0.initImage('${URL}')\n`);
    expect(placeDroppedImage('osc(10).out()', URL)?.source).toBe('s0');
  });

  it('takes the next source that is free, after the lines of the others', () => {
    const doc = "// cat\ns0.initImage('a.png')\ns2.initVideo('b.mp4')\nsrc(s0).out()";
    expect(drop(doc)).toBe(`// cat\ns0.initImage('a.png')\ns2.initVideo('b.mp4')\ns1.initImage('${URL}')\nsrc(s0).out()`);
    expect(drop("src(s0).out()\ns0.initImage('a.png')")).toBe(`src(s0).out()\ns0.initImage('a.png')\ns1.initImage('${URL}')`);
  });

  it('replaces the picture of the source it was dropped on, a video too', () => {
    const doc = "s0.initImage('a.png')\ns1.initVideo(\"b.mp4\")\nsrc(s0).blend(src(s1)).out()";
    expect(drop(doc, 's0')).toBe(`s0.initImage('${URL}')\ns1.initVideo("b.mp4")\nsrc(s0).blend(src(s1)).out()`);
    expect(drop(doc, 's1')).toBe(`s0.initImage('a.png')\ns1.initImage('${URL}')\nsrc(s0).blend(src(s1)).out()`);
  });

  it('adds the image when the source to replace is gone meanwhile', () => {
    expect(drop('osc(10).out()', 's1')).toBe(`s0.initImage('${URL}')\nosc(10).out()`);
  });

  it('has no place left when s0 to s3 are all taken', () => {
    const doc = "s0.initImage('a')\ns1.initImage('b')\ns2.initImage('c')\ns3.initImage('d')\nsrc(s0).out()";
    expect(placeDroppedImage(doc, URL)).toBeNull();
    expect(drop(doc, 's3')).toContain(`s3.initImage('${URL}')`);
  });

  it('replaces a picture that is a long data: URL whole', () => {
    const old = `data:image/png;base64,${'iVBORw0KGgo'.repeat(400)}`;
    expect(drop(`s0.initImage('${old}')\nsrc(s0).out()`, 's0')).toBe(`s0.initImage('${URL}')\nsrc(s0).out()`);
  });
});

describe('the source a line gives a picture to', () => {
  const doc = "osc(10).out()\n  s1.initImage('a.png')\nsrc(s1).out()";

  it('is named when the position is on such a line', () => {
    expect(sourceOnLine(doc, doc.indexOf('a.png'))).toBe('s1');
    expect(sourceOnLine(doc, doc.indexOf('  s1'))).toBe('s1');
  });

  it('is nothing on a line without one', () => {
    expect(sourceOnLine(doc, 3)).toBeUndefined();
    expect(sourceOnLine(doc, doc.length)).toBeUndefined();
  });
});

describe('the size a dropped image is kept at', () => {
  it('brings the longer side down to the limit, keeping the proportions', () => {
    expect(fitWithin(4000, 3000, 1024)).toEqual({ width: 1024, height: 768 });
    expect(fitWithin(3000, 4000, 1024)).toEqual({ width: 768, height: 1024 });
    expect(fitWithin(5000, 10, 1024)).toEqual({ width: 1024, height: 2 });
  });

  it('never enlarges', () => {
    expect(fitWithin(640, 480, 1024)).toEqual({ width: 640, height: 480 });
    expect(fitWithin(1024, 1024, 1024)).toEqual({ width: 1024, height: 1024 });
  });
});

describe('what a dropped file is refused for', () => {
  it('takes images', () => {
    expect(droppedFileRefusal({ name: 'cat.png', type: 'image/png', size: 9_000_000 })).toBeNull();
    expect(droppedFileRefusal({ name: 'cat.gif', type: 'image/gif', size: GIF_MAX_BYTES })).toBeNull();
  });

  it('refuses a video, and says how to use one', () => {
    expect(droppedFileRefusal({ name: 'clip.mp4', type: 'video/mp4', size: 10 })).toMatch(/initVideo/);
  });

  it('refuses what is not an image, by its name', () => {
    expect(droppedFileRefusal({ name: 'notes.txt', type: 'text/plain', size: 10 })).toMatch(/notes\.txt is not an image/);
  });

  it('refuses a GIF too large to keep whole (shrinking it would stop it moving)', () => {
    expect(droppedFileRefusal({ name: 'cat.gif', type: 'image/gif', size: GIF_MAX_BYTES + 1 })).toMatch(/cat\.gif.*initImage\('https/);
  });
});
