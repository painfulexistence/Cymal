import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CYMAL_SAMPLE_MAPS, CYMAL_SOUNDS } from './sampleMaps';

// read from disk: a module cannot import from public/ (Vite warns)
const readManifest = (kit: string) =>
  JSON.parse(fs.readFileSync(path.resolve(__dirname, `../public/samples/${kit}/manifest.json`), 'utf8')) as Record<string, unknown>;
const drumsManifest = readManifest('drums');
const bassManifest = readManifest('bass');

/** Matches superdough's `getBaseURL(url)` which strips the trailing slash before `baseUrl + entry`. */
function superdoughBaseUrl(url: string): string {
  return url.split('/').slice(0, -1).join('/');
}

describe('CYMAL_SAMPLE_MAPS local bundled manifests', () => {
  const localMaps = CYMAL_SAMPLE_MAPS.filter((u) => !/^https?:\/\//.test(u));

  it('includes bundled drums and bass manifests', () => {
    expect(localMaps).toContain('/samples/drums/manifest.json');
    expect(localMaps).toContain('/samples/bass/manifest.json');
  });

  it('joins cleanly with superdough getBaseURL(url) + entry without missing slashes', () => {
    const cases: Array<[string, Record<string, unknown>]> = [
      ['/samples/drums/manifest.json', drumsManifest],
      ['/samples/bass/manifest.json', bassManifest],
    ];

    for (const [mapUrl, manifest] of cases) {
      expect(manifest._base).toBeUndefined();
      const base = superdoughBaseUrl(mapUrl);
      const entries: string[] = [];
      for (const [key, val] of Object.entries(manifest)) {
        if (key === '_base') continue;
        if (Array.isArray(val)) entries.push(...(val as string[]));
        else if (val && typeof val === 'object') entries.push(...(Object.values(val) as string[]));
      }
      expect(entries.length).toBeGreaterThan(0);

      for (const entry of entries) {
        // Leading slash is required because superdough strips the trailing slash from `base`
        expect(entry.startsWith('/'), `${mapUrl}: entry "${entry}" must start with "/"`).toBe(true);
        const resolvedUrl = `${base}${entry}`;
        expect(resolvedUrl).toMatch(/^\/samples\/(drums|bass)\/[A-Za-z0-9_]+\/[A-Za-z0-9_]+\.wav$/);
      }
    }
  });
});

describe('CYMAL_SOUNDS', () => {
  it('begins with the drums of the bundled manifest, without the bank variants, then its bass', () => {
    const bundled = [...Object.keys(drumsManifest).filter((name) => !name.includes('_')), ...Object.keys(bassManifest)];
    expect(bundled).toContain('bd');
    expect(bundled).toContain('bass');
    expect(CYMAL_SOUNDS.slice(0, bundled.length)).toEqual(bundled);
  });
});

describe('the crash cymbal', () => {
  it('has one name, cr, as in Strudel: no crash alias', () => {
    expect(Object.keys(drumsManifest)).toContain('cr');
    expect(Object.keys(drumsManifest)).not.toContain('crash');
    expect(CYMAL_SOUNDS).not.toContain('crash');
  });
});
