import { SLANG_PRIMITIVE_SHADERS } from './generated/slangShaders';

/**
 * Bridge shaders are written once in Slang (`slang/bridge*.slang`) and call the upstream chain through
 * placeholders such as `fx_scene_sdf`. This instantiates one for a call site: the placeholders become
 * the upstream functions, the bridge function gets its own name, and its helpers get an id suffix so
 * two bridges of the same kind can sit in one fused pass.
 */
export function instantiateBridge(
  name: string,
  id: number | string,
  fnName: string,
  placeholders: Readonly<Record<string, string>>,
): { glsl: string; wgsl: string } {
  const compiled = SLANG_PRIMITIVE_SHADERS[name];
  if (!compiled) throw new Error(`[fxlang] Missing compiled Slang bridge "${name}"; run pnpm build:slang.`);
  const rename = (code: string, helperPrefix: string) => {
    let out = code
      .replace(new RegExp(`\\b${helperPrefix}_${name}_`, 'g'), `${helperPrefix}_${name}${id}_`)
      .replace(new RegExp(`\\bfx_prim_${name}\\b`, 'g'), fnName);
    for (const [ph, upstream] of Object.entries(placeholders)) {
      out = out.replace(new RegExp(`\\b${ph}\\b`, 'g'), upstream);
    }
    return out;
  };
  return { glsl: rename(compiled.glsl, 'fx_sg'), wgsl: rename(compiled.wgsl, 'fx_sw') };
}
