import {
  Filter,
  GlProgram,
  GpuProgram,
  RenderTexture,
  Texture,
  TexturePool,
  UniformGroup,
  type FilterSystem,
  type RenderSurface,
  type UniformData,
} from 'pixi.js';
import type { FxEffectOptions, FxEffectStats, FxPassDesc, FxPassList } from '@cymal/fxlang/types';
import { FxParams } from './FxParams';
import { buildGlslFragment, FX_VERTEX_GLSL } from './glslPrelude';
import { buildWgslShader } from './wgslPrelude';

/** A texture, or one that changes with the effect's time in seconds (the frames of an animated GIF). */
export type FxTextureInput = Texture | ((seconds: number) => Texture);

interface CompiledPass {
  desc: FxPassDesc;
  filter: Filter;
  uniforms: UniformGroup;
  resolutionBuf: Float32Array;
  texMaxBufs: Map<string, Float32Array>;
  texSizeBufs: Map<string, Float32Array>;
}

interface FeedbackPair {
  read: RenderTexture;
  write: RenderTexture;
  width: number;
  height: number;
  resolution: number;
  initialized: boolean;
}

/**
 * Pixi v8 `Filter` subclass that executes an entire `FxPassList` inside a single `apply()` call.
 *
 * - Dual-backend: creates both `GlProgram` (WebGL2) and `GpuProgram` (WebGPU) when `desc.wgsl` is provided.
 * - Single-pass lists with no extra textures or feedback targets run directly with zero extra allocation.
 * - Multi-pass lists rent pooled intermediate textures via `TexturePool` (respecting `target.scale`)
 *   and return them immediately after `apply()`.
 * - `feedback: true` targets maintain persistent ping-pong `[read, write]` `RenderTexture` pairs,
 *   binding `$prev:<target>` to `read`, rendering into `write`, and swapping at the end of `apply()`.
 * - `$tex:<name>` inputs read a texture the host supplies with `setTexture(name, texture)` (a font
 *   atlas, say). The filter does not own it: the host loads it and destroys it.
 */
export class FxFilter extends Filter {
  private readonly compiledByKey = new Map<string, CompiledPass>();
  private readonly feedbackTargets = new Map<string, FeedbackPair>();
  private readonly hostTextures = new Map<string, FxTextureInput>();
  /** The time of the frame being drawn, for textures that change with it. */
  private frameTime = 0;
  private activePasses: CompiledPass[] = [];
  private passList: FxPassList;
  private readonly params: FxParams;
  private readonly options: Required<Pick<FxEffectOptions, 'resolution' | 'time' | 'antialias' | 'padding'>> & {
    timeWrap?: number;
  };
  private readonly startMs = performance.now();
  private manualTime = 0;
  private lastWidth = 0;
  private lastHeight = 0;

  constructor(passList: FxPassList, params: FxParams, options: FxEffectOptions = {}) {
    // Base Filter needs a valid glProgram/gpuProgram even though apply() delegates to compiled passes.
    const first = passList.passes[0];
    const baseGlProgram = first
      ? GlProgram.from({
          vertex: FX_VERTEX_GLSL,
          fragment: buildGlslFragment(first),
          name: first.key,
        })
      : undefined;
    const baseGpuProgram = first?.wgsl
      ? GpuProgram.from({
          vertex: { source: buildWgslShader(first), entryPoint: 'mainVertex' },
          fragment: { source: buildWgslShader(first), entryPoint: 'mainFragment' },
        })
      : undefined;

    super({
      glProgram: baseGlProgram,
      gpuProgram: baseGpuProgram,
      antialias: options.antialias ?? 'off',
      resolution: 'inherit',
      padding: options.padding ?? 0,
      clipToViewport: true,
    });

    this.passList = passList;
    this.params = params;
    this.options = {
      resolution: options.resolution ?? 1,
      time: options.time ?? 'auto',
      timeWrap: options.timeWrap,
      antialias: options.antialias ?? 'off',
      padding: options.padding ?? 0,
    };

    this.setPassList(passList);
  }

  get time(): number {
    return this.manualTime;
  }

  set time(seconds: number) {
    this.manualTime = seconds;
  }

  get stats(): FxEffectStats {
    const targetCount = Object.keys(this.passList.targets).length;
    let totalPixels = 0;
    if (this.lastWidth > 0 && this.lastHeight > 0) {
      for (const desc of Object.values(this.passList.targets)) {
        const s = Math.min(this.options.resolution, desc.scale);
        totalPixels += Math.round(this.lastWidth * s) * Math.round(this.lastHeight * s);
      }
    }
    return {
      passes: this.activePasses.length,
      targets: targetCount,
      totalPixels,
    };
  }

  /**
   * Supply (or with `null`, take away) the texture that passes read as `$tex:<name>`. Until it is
   * supplied those passes read an empty texture. It survives `setPassList`.
   */
  setTexture(name: string, texture: FxTextureInput | null): void {
    if (texture) this.hostTextures.set(name, texture);
    else this.hostTextures.delete(name);
  }

  /** Forget feedback history, so trails restart from nothing on the next frame (e.g. at a scene cut). */
  resetState(): void {
    for (const pair of this.feedbackTargets.values()) pair.initialized = false;
  }

  /** Hot-swap the PassList while reusing cached `GlProgram`s & `Filter`s for matching `key`s. */
  setPassList(next: FxPassList): void {
    this.passList = next;

    // Destroy any persistent feedback targets that are no longer declared as feedback in `next`
    for (const [targetId, pair] of this.feedbackTargets) {
      if (!next.targets[targetId]?.feedback) {
        pair.read.destroy(true);
        pair.write.destroy(true);
        this.feedbackTargets.delete(targetId);
      }
    }

    const nextActive: CompiledPass[] = [];
    for (const desc of next.passes) {
      let compiled = this.compiledByKey.get(desc.key);
      if (!compiled) {
        compiled = this.compilePass(desc);
        this.compiledByKey.set(desc.key, compiled);
      } else {
        compiled.desc = desc;
      }
      nextActive.push(compiled);
    }
    this.activePasses = nextActive;
  }

  private compilePass(desc: FxPassDesc): CompiledPass {
    const resolutionBuf = new Float32Array([1, 1]);
    const texMaxBufs = new Map<string, Float32Array>();
    const extraUniformDefs: Record<string, UniformData> = {};
    const extraResources: Record<string, unknown> = {};

    for (const texName of desc.resources.textures) {
      const buf = new Float32Array([1, 1]);
      texMaxBufs.set(texName, buf);
      extraUniformDefs[`uTexMax_${texName}`] = { value: buf, type: 'vec2<f32>' };
      extraResources[`uTex_${texName}`] = Texture.EMPTY.source;
    }
    // after every uTexMax_*, as the WGSL uniform struct lists them (wgslPrelude.ts)
    const texSizeBufs = new Map<string, Float32Array>();
    for (const texName of desc.resources.textures) {
      const buf = new Float32Array([1, 1]);
      texSizeBufs.set(texName, buf);
      extraUniformDefs[`uTexSize_${texName}`] = { value: buf, type: 'vec2<f32>' };
    }

    const uniforms = new UniformGroup({
      fx_time: { value: 0, type: 'f32' },
      fx_resolution: { value: resolutionBuf, type: 'vec2<f32>' },
      ...this.params.createUniformDefs(desc.resources.params),
      ...extraUniformDefs,
    });

    const glProgram = GlProgram.from({
      vertex: FX_VERTEX_GLSL,
      fragment: buildGlslFragment(desc),
      name: desc.key,
    });

    const gpuProgram = desc.wgsl
      ? GpuProgram.from({
          vertex: { source: buildWgslShader(desc), entryPoint: 'mainVertex' },
          fragment: { source: buildWgslShader(desc), entryPoint: 'mainFragment' },
        })
      : undefined;

    const filter = new Filter({
      glProgram,
      gpuProgram,
      resources: {
        fxUniforms: uniforms,
        ...extraResources,
      },
      antialias: this.options.antialias,
      resolution: 'inherit',
      padding: this.options.padding,
      clipToViewport: true,
    });

    return { desc, filter, uniforms, resolutionBuf, texMaxBufs, texSizeBufs };
  }

  private resolveTime(): number {
    const raw = this.options.time === 'manual' ? this.manualTime : (performance.now() - this.startMs) * 0.001;
    const wrap = this.options.timeWrap;
    return wrap && wrap > 0 ? raw % wrap : raw;
  }

  private ensureFeedbackTargets(width: number, height: number, baseResolution: number): void {
    for (const [targetId, targetDesc] of Object.entries(this.passList.targets)) {
      if (!targetDesc.feedback) continue;
      const effectiveScale = Math.min(this.options.resolution, targetDesc.scale);
      const effectiveRes = Math.max(0.0625, baseResolution * effectiveScale);

      let pair = this.feedbackTargets.get(targetId);
      if (!pair) {
        const read = RenderTexture.create({
          width,
          height,
          resolution: effectiveRes,
          dynamic: true,
        });
        const write = RenderTexture.create({
          width,
          height,
          resolution: effectiveRes,
          dynamic: true,
        });
        pair = { read, write, width, height, resolution: effectiveRes, initialized: false };
        this.feedbackTargets.set(targetId, pair);
      } else if (pair.width !== width || pair.height !== height || pair.resolution !== effectiveRes) {
        pair.read.resize(width, height, effectiveRes);
        pair.write.resize(width, height, effectiveRes);
        pair.width = width;
        pair.height = height;
        pair.resolution = effectiveRes;
        pair.initialized = false;
      }
    }
  }

  private resolveInputTexture(
    targetRef: string,
    sourceInput: Texture,
    rented: Map<string, Texture>,
  ): Texture {
    if (targetRef === '$source') return sourceInput;
    if (targetRef.startsWith('$tex:')) {
      const texture = this.hostTextures.get(targetRef.slice(5));
      return (typeof texture === 'function' ? texture(this.frameTime) : texture) ?? Texture.EMPTY;
    }
    if (targetRef.startsWith('$prev:')) {
      const targetId = targetRef.slice(6);
      const pair = this.feedbackTargets.get(targetId);
      // On frame 0 (or right after resize), bind Texture.EMPTY so we never disturb FilterSystem's FBO with an ad-hoc clear
      return pair && pair.initialized ? pair.read : Texture.EMPTY;
    }
    const fb = this.feedbackTargets.get(targetRef);
    if (fb) return fb.write;
    return rented.get(targetRef) ?? sourceInput;
  }

  private bindExtraTextures(pass: CompiledPass, sourceInput: Texture, rented: Map<string, Texture>): void {
    for (const texName of pass.desc.resources.textures) {
      const targetRef = pass.desc.inputs[texName] ?? '$source';
      const tex = this.resolveInputTexture(targetRef, sourceInput, rented);
      pass.filter.resources[`uTex_${texName}`] = tex.source;
      const buf = pass.texMaxBufs.get(texName);
      if (buf) {
        const sw = tex.source?.width || 1;
        const sh = tex.source?.height || 1;
        const fw = tex.frame?.width ?? sw;
        const fh = tex.frame?.height ?? sh;
        buf[0] = fw / sw;
        buf[1] = fh / sh;
      }
      const size = pass.texSizeBufs.get(texName);
      if (size) {
        size[0] = tex.frame?.width || tex.source?.width || 1;
        size[1] = tex.frame?.height || tex.source?.height || 1;
      }
    }
  }

  private unbindExtraTextures(pass: CompiledPass): void {
    for (const texName of pass.desc.resources.textures) {
      pass.filter.resources[`uTex_${texName}`] = Texture.EMPTY.source;
    }
  }

  private syncPassUniforms(pass: CompiledPass, time: number, width: number, height: number): void {
    pass.uniforms.uniforms.fx_time = time;
    pass.resolutionBuf[0] = width;
    pass.resolutionBuf[1] = height;
    this.params.writeToUniformGroup(pass.desc.resources.params, pass.uniforms);
    pass.uniforms.update();
  }

  override apply(filterManager: FilterSystem, input: Texture, output: RenderSurface, clearMode: boolean): void {
    const count = this.activePasses.length;
    if (count === 0) return;

    const width = input.frame?.width || input.width || 1;
    const height = input.frame?.height || input.height || 1;
    const baseResolution =
      (input.source as { _resolution?: number; resolution?: number } | undefined)?._resolution ??
      input.source?.resolution ??
      1;
    this.lastWidth = width;
    this.lastHeight = height;
    const time = this.resolveTime();
    this.frameTime = time;

    const hasFeedback = this.feedbackTargets.size > 0 || Object.values(this.passList.targets).some((t) => t.feedback);

    // Fast path: single-pass effect with no extra textures or feedback runs directly with zero extra allocation
    if (count === 1 && !hasFeedback && this.activePasses[0].desc.resources.textures.length === 0) {
      const pass = this.activePasses[0];
      pass.filter.blendMode = this.blendMode;
      this.syncPassUniforms(pass, time, width, height);
      filterManager.applyFilter(pass.filter, input, output, clearMode);
      return;
    }

    if (hasFeedback) {
      this.ensureFeedbackTargets(width, height, baseResolution);
    }

    // Multi-pass chain: rent pooled textures for non-feedback intermediate targets and return them right after
    const rented = new Map<string, Texture>();
    const writtenFeedback = new Set<string>();
    try {
      for (let i = 0; i < count; i++) {
        const pass = this.activePasses[i];
        const outId = pass.desc.output;
        const isLast = outId === 'screen' || (i === count - 1 && !this.passList.targets[outId]?.feedback);
        const inputName = pass.desc.inputs.fx_input ?? '$source';
        const inTex = this.resolveInputTexture(inputName, input, rented);

        let outSurface: RenderSurface = output;
        let outScale = 1;
        if (!isLast) {
          const targetDesc = this.passList.targets[outId];
          outScale = Math.min(this.options.resolution, targetDesc?.scale ?? 1);
          if (targetDesc?.feedback) {
            outSurface = this.feedbackTargets.get(outId)!.write;
            writtenFeedback.add(outId);
          } else {
            let targetTex = rented.get(outId);
            if (!targetTex) {
              targetTex =
                outScale === 1
                  ? TexturePool.getSameSizeTexture(input)
                  : TexturePool.getOptimalTexture({
                      width,
                      height,
                      resolution: Math.max(0.0625, baseResolution * outScale),
                    });
              rented.set(outId, targetTex);
            }
            outSurface = targetTex;
          }
        }

        const passWidth = Math.max(1, Math.round(width * outScale));
        const passHeight = Math.max(1, Math.round(height * outScale));

        this.bindExtraTextures(pass, input, rented);
        pass.filter.blendMode = isLast ? this.blendMode : 'normal';
        this.syncPassUniforms(pass, time, passWidth, passHeight);
        filterManager.applyFilter(pass.filter, inTex, outSurface, isLast ? clearMode : true);
      }

      // Swap ping-pong buffers for any feedback targets written this frame
      for (const targetId of writtenFeedback) {
        const pair = this.feedbackTargets.get(targetId);
        if (pair) {
          const prevRead = pair.read;
          pair.read = pair.write;
          pair.write = prevRead;
          pair.initialized = true;
        }
      }
    } finally {
      for (const pass of this.activePasses) {
        if (pass.desc.resources.textures.length > 0) {
          this.unbindExtraTextures(pass);
        }
      }
      for (const tex of rented.values()) {
        TexturePool.returnTexture(tex);
      }
    }
  }

  override destroy(): void {
    for (const compiled of this.compiledByKey.values()) {
      this.unbindExtraTextures(compiled);
      compiled.filter.destroy();
    }
    this.compiledByKey.clear();
    this.activePasses = [];

    for (const pair of this.feedbackTargets.values()) {
      pair.read.destroy(true);
      pair.write.destroy(true);
    }
    this.feedbackTargets.clear();
    this.hostTextures.clear();

    super.destroy();
  }
}
