import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  ensureSlangc,
  generateSlangShadersModuleCode,
  isSlangCacheFresh,
} from './scripts/slangCompiler.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultSlangDir = path.join(__dirname, 'src/primitives/slang');
const defaultOutFile = path.join(__dirname, 'src/primitives/generated/slangShaders.ts');
const manifestFile = path.join(__dirname, 'scripts/manifest.mjs');

/** Re-read the manifest on every compile, so a new primitive is picked up without restarting Vite. */
async function loadManifest() {
  const url = `${pathToFileURL(manifestFile).href}?t=${Date.now()}`;
  return (await import(url)).SLANG_PRIMITIVE_MANIFEST;
}

/**
 * Vite plugin that compiles `@cymal/pixi-effect`'s `.slang` primitives into dual-backend
 * GLSL ES 3.00 + WGSL code **in memory** during `vite dev` and `vite build` (never dirtying git).
 *
 * - Editing any `.slang` file triggers instant in-memory recompilation + Vite HMR.
 * - Gracefully falls back to committed `slangShaders.ts` when `slangc` is not installed.
 *
 * @returns {import('vite').Plugin}
 */
export function effectSlangPlugin(options = {}) {
  const slangDir = path.resolve(options.slangDir ?? defaultSlangDir);
  const targetFile = path.resolve(options.outFile ?? defaultOutFile);
  let cachedCode = null;

  const compileInMemory = async (quiet = false) => {
    const res = generateSlangShadersModuleCode({
      slangDir,
      manifest: await loadManifest(),
      fallbackFile: targetFile,
      quiet,
    });
    cachedCode = res.code;
    if (!res.skipped && !res.cached) {
      console.log(`[fxlang] Compiled ${res.compiled} .slang primitives -> GLSL + WGSL (in-memory)`);
    }
    return cachedCode;
  };

  return {
    name: 'pixi-lab-effect-slang',
    async buildStart() {
      cachedCode = null;
      if (!isSlangCacheFresh({ slangDir, manifest: await loadManifest(), fallbackFile: targetFile })) {
        await ensureSlangc({ quiet: false });
      }
    },
    async load(id) {
      const cleanId = id.split('?')[0];
      if (path.resolve(cleanId) === targetFile) {
        return cachedCode ?? (await compileInMemory(false));
      }
      return null;
    },
    configureServer(server) {
      server.watcher.add([slangDir, manifestFile]);
    },
    async handleHotUpdate(ctx) {
      // A .slang source, the manifest (new or changed primitives) or the committed output (`build:slang`)
      const file = path.resolve(ctx.file);
      const slangEdit = file.startsWith(slangDir) && file.endsWith('.slang');
      if (slangEdit || file === manifestFile || file === targetFile) {
        cachedCode = null;
        if (slangEdit || file === manifestFile) await ensureSlangc({ quiet: false });
        await compileInMemory(true);
        const mod = ctx.server.moduleGraph.getModuleById(targetFile);
        if (mod) {
          ctx.server.moduleGraph.invalidateModule(mod);
          return [mod];
        }
        return [];
      }
      return undefined;
    },
  };
}
