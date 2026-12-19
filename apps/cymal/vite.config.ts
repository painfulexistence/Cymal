import fs from 'node:fs';
import path from 'node:path';
import { effectSlangPlugin } from '@cymal/pixi-effect/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const SOUNDS_ID = 'virtual:cymal-sounds';
const SAMPLE_KITS = ['drums', 'bass'];

/**
 * `virtual:cymal-sounds`: the sound names of the bundled sample manifests, one list per kit
 * (`export const drums = ['bd', ...]`). The manifests stay in `public/`, where the engine fetches
 * them by address, and a module cannot import from there (Vite warns); this reads them from disk
 * when the module is built, so the names in the code are always the manifests' own.
 */
function cymalSounds(): Plugin {
  const manifestPath = (kit: string) => path.resolve(import.meta.dirname, `public/samples/${kit}/manifest.json`);
  return {
    name: 'cymal-sounds',
    resolveId: (id) => (id === SOUNDS_ID ? `\0${SOUNDS_ID}` : undefined),
    load(id) {
      if (id !== `\0${SOUNDS_ID}`) return undefined;
      return SAMPLE_KITS.map((kit) => {
        // the dev server gives the module again when a manifest changes
        this.addWatchFile(manifestPath(kit));
        const names = Object.keys(JSON.parse(fs.readFileSync(manifestPath(kit), 'utf8')));
        return `export const ${kit} = ${JSON.stringify(names)};`;
      }).join('\n');
    },
  };
}

export default defineConfig({
  plugins: [effectSlangPlugin(), react(), cymalSounds()],
});
