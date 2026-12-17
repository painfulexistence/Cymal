import type { FxParamSlot, FxPassDesc } from '@cymal/fxlang/types';

function wgslType(t: FxParamSlot['type']): string {
  if (t === 'f32') return 'f32';
  if (t === 'vec2') return 'vec2<f32>';
  return 'vec4<f32>';
}

/**
 * Assemble a complete Pixi v8 WebGPU WGSL shader (vertex + fragment) from a pass's
 * contract-compliant `wgsl` body (`fx_prim_*` + `fn fx_main(uv: vec2<f32>) -> vec4<f32>`).
 */
export function buildWgslShader(pass: FxPassDesc): string {
  if (!pass.wgsl) {
    throw new Error(`Pass "${pass.key}" does not contain a WGSL shader body.`);
  }

  const uniformFields = [
    '  fx_time: f32,',
    '  fx_resolution: vec2<f32>,',
    ...pass.resources.params.map((p) => `  ${p.name}: ${wgslType(p.type)},`),
    ...pass.resources.textures.map((name) => `  uTexMax_${name}: vec2<f32>,`),
    ...pass.resources.textures.map((name) => `  uTexSize_${name}: vec2<f32>,`),
  ].join('\n');

  const extraTextures = pass.resources.textures
    .map(
      (name, idx) =>
        `@group(1) @binding(${idx + 1}) var uTex_${name}: texture_2d<f32>;\n` +
        `fn fx_sample_${name}(uv: vec2<f32>) -> vec4<f32> {\n` +
        `  return textureSampleLevel(uTex_${name}, uSampler, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)) * fxUniforms.uTexMax_${name}, 0.0);\n` +
        `}`,
    )
    .join('\n');

  return /* wgsl */ `struct GlobalFilterUniforms {
  uInputSize: vec4<f32>,
  uInputPixel: vec4<f32>,
  uInputClamp: vec4<f32>,
  uOutputFrame: vec4<f32>,
  uGlobalFrame: vec4<f32>,
  uOutputTexture: vec4<f32>,
};

struct FxUniforms {
${uniformFields}
};

@group(0) @binding(0) var<uniform> gfu: GlobalFilterUniforms;
@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler: sampler;

@group(1) @binding(0) var<uniform> fxUniforms: FxUniforms;

struct VSOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) vFxUv: vec2<f32>,
};

fn filterVertexPosition(aPosition: vec2<f32>) -> vec4<f32> {
  var position = aPosition * gfu.uOutputFrame.zw + gfu.uOutputFrame.xy;
  position.x = position.x * (2.0 / gfu.uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * gfu.uOutputTexture.z / gfu.uOutputTexture.y) - gfu.uOutputTexture.z;
  return vec4<f32>(position, 0.0, 1.0);
}

@vertex
fn mainVertex(@location(0) aPosition: vec2<f32>) -> VSOutput {
  return VSOutput(filterVertexPosition(aPosition), aPosition);
}

fn fx_to_tex_uv(uv: vec2<f32>) -> vec2<f32> {
  let scale = gfu.uOutputFrame.zw * gfu.uInputSize.zw;
  return clamp(uv * scale, gfu.uInputClamp.xy, gfu.uInputClamp.zw);
}

fn fx_sample_input(uv: vec2<f32>) -> vec4<f32> {
  // Level 0 explicitly: filter inputs have no mips, and implicit-LOD textureSample is illegal
  // inside non-uniform control flow (loops / branches in primitives such as pixelOutline).
  return textureSampleLevel(uTexture, uSampler, fx_to_tex_uv(uv), 0.0);
}
${extraTextures ? `\n${extraTextures}\n` : ''}
${pass.wgsl.trim()}

@fragment
fn mainFragment(@location(0) vFxUv: vec2<f32>) -> @location(0) vec4<f32> {
  return fx_main(vFxUv);
}
`;
}
