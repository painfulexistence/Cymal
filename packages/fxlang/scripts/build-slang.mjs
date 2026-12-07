import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SLANG_PRIMITIVE_MANIFEST } from './manifest.mjs';
import { compileAllSlangPrimitives } from './slangCompiler.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const slangDir = path.join(pkgRoot, 'src/primitives/slang');
const outFile = path.join(pkgRoot, 'src/primitives/generated/slangShaders.ts');

const res = compileAllSlangPrimitives({
  slangDir,
  manifest: SLANG_PRIMITIVE_MANIFEST,
  outFile,
});

if (res.skipped) {
  console.log('[build:slang] Skipped (using committed generated shaders).');
} else {
  console.log(`[build:slang] Compiled ${res.compiled} Slang primitives -> GLSL + WGSL (${res.changed ? 'updated' : 'up to date'}).`);
}
