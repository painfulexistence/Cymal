import { SLANG_PRIMITIVE_SHADERS } from './generated/slangShaders';

/**
 * Body of one multipass sub-pass: the Slang-compiled kernel function(s) followed by a one-line
 * `fx_main` per backend that calls them with this instance's uniforms. Keeps all shader logic in
 * `slang/*.slang` (single source); only the glue that names uniforms and textures is per-backend,
 * the same thing the compiler emits for fused pixel passes.
 *
 * `fx_sample(tex, uv)` in the GLSL glue is expanded by the GLSL prelude; the WGSL glue calls
 * `fx_sample_input(uv)` / `fx_sample_<tex>(uv)` directly.
 */
export function kernelPass(
  kernels: string | readonly string[],
  main: { glsl: string; wgsl: string },
): { glsl: string; wgsl: string } {
  const names = typeof kernels === 'string' ? [kernels] : kernels;
  const compiled = names.map((name) => {
    const k = SLANG_PRIMITIVE_SHADERS[name];
    if (!k) throw new Error(`[fxlang] Missing compiled Slang kernel "${name}" (run build:slang).`);
    return k;
  });
  return {
    glsl: [...compiled.map((k) => k.glsl), main.glsl].join('\n\n'),
    wgsl: [...compiled.map((k) => k.wgsl), main.wgsl].join('\n\n'),
  };
}
