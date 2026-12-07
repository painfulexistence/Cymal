import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SLANG_PRIMITIVE_MANIFEST } from './scripts/manifest.mjs';
import { generateSlangShadersModuleCode } from './scripts/slangCompiler.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultSlangDir = path.join(__dirname, 'src/primitives/slang');
const defaultOutFile = path.join(__dirname, 'src/primitives/generated/slangShaders.ts');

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

  const compileInMemory = (quiet = false) => {
    const res = generateSlangShadersModuleCode({
      slangDir,
      manifest: SLANG_PRIMITIVE_MANIFEST,
      fallbackFile: targetFile,
      quiet,
    });
    cachedCode = res.code;
    if (!res.skipped && !res.cached) {
      console.log(`[effect-slang] Compiled ${res.compiled} .slang primitives -> GLSL + WGSL (in-memory)`);
    }
    return cachedCode;
  };

  return {
    name: 'pixi-lab-effect-slang',
    buildStart() {
      cachedCode = null;
    },
    load(id) {
      const cleanId = id.split('?')[0];
      if (path.resolve(cleanId) === targetFile) {
        return cachedCode ?? compileInMemory(false);
      }
      return null;
    },
    configureServer(server) {
      server.watcher.add(slangDir);
    },
    handleHotUpdate(ctx) {
      if (path.resolve(ctx.file).startsWith(slangDir) && ctx.file.endsWith('.slang')) {
        cachedCode = null;
        compileInMemory(true);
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
