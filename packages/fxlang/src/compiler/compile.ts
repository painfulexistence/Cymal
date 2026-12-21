import type {
  FxDomain,
  FxExpandContext,
  FxPassDesc,
  FxPassList,
  FxParamSlot,
  FxParamType,
  FxParamValue,
  FxPrimitiveDef,
  FxTargetDesc,
  FxTextureDesc,
} from '../types';
import { compileArrangement, isArrangedChain, misplacedArrangeError, type FxArrangement } from './arrange';
import { hashKey } from './hash';
import {
  createChain,
  isFxChain,
  isFxDynamicFn,
  isFxOptionsArg,
  isFxParamRef,
  isFxSourceRef,
  type FxArg,
  type FxChain,
  type FxDynamicFn,
  type FxEvalContext,
  type FxNode,
} from './ir';
import {
  FxRegistry,
  getPrimitiveInputDomainKey,
  getPrimitiveOutputDomain,
  type FxPrimitiveRegistry,
} from './registry';

export interface CompileFxOptions {
  /** Custom primitive registry (defaults to global `FxRegistry`). */
  registry?: FxPrimitiveRegistry;
  /** Debug option: emit one pass per transform step without pixel fusion (for equivalence testing). */
  noFusion?: boolean;
  /** Target shader languages (defaults to `{ glsl: true, wgsl: true }` whenever primitives provide WGSL). */
  targets?: {
    glsl?: boolean;
    wgsl?: boolean;
  };
}

export interface FxDynamicBinding {
  readonly name: string;
  readonly type: FxParamType;
  readonly evaluate: FxDynamicFn;
}

export interface CompiledFxLive {
  readonly passList: FxPassList;
  readonly bindings: readonly FxDynamicBinding[];
  /** Evaluate all dynamic `() => ...` parameter bindings and write them into an `FxParams`-compatible target. */
  apply(target: { set(name: string, value: FxParamValue): void }, ctx: FxEvalContext): void;
  /**
   * Set when the script has a `stitch(...)`: one compiled scene per `scene()`, each with the rest of the
   * script around it. `passList` / `bindings` / `apply` above are then the first scene's; drive the rest with
   * `FxScenePlayer` (pixi-effect) or `arrangement.locate()`.
   */
  readonly arrangement?: FxArrangement<CompiledFxLive>;
  /**
   * From a `speed = ...` line before the chain: how fast `time` runs (Hydra's `speed`). The host
   * advances `time` by `dt * speed(ctx)` each frame; without it the rate is 1.
   */
  readonly speed?: (ctx: FxEvalContext) => number;
}

interface PassBuildState {
  passIndex: number;
  usedPrimitives: Set<string>;
  glslSnippets: string[];
  wgslSnippets: string[];
  hoistedGlsl: string[];
  hoistedWgsl: string[];
  hoistCounter: number;
  allHaveWgsl: boolean;
  params: FxParamSlot[];
  paramByName: Map<string, FxParamSlot>;
  autoParamCounter: number;
  structuralTokens: string[];
  dynamicBindings?: FxDynamicBinding[];
  /** Names of the script's picture sources this pass samples (`src(s0)`). */
  textures: string[];
  /** The pass list's picture sources, filled as passes use them. */
  sources: Record<string, FxTextureDesc>;
  /** The targets this pass reads argument chains from, by the name it samples each under. */
  targetInputs: Record<string, string>;
}

/**
 * In place of a chain given as an argument that needs passes of its own (`.blend(osc().bloom(), 0.5)`):
 * the chain is drawn to a target first, and this reads that target. Its one argument is the target's name.
 */
const TARGET_SRC = '$target';

function isTargetSrc(node: FxNode): boolean {
  return node.primitive === TARGET_SRC;
}

function formatGlslLiteral(type: FxParamType, value: FxParamValue): string {
  const fmt = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));
  if (type === 'f32') {
    const v = typeof value === 'number' ? value : Number(value[0] ?? 0);
    return fmt(v);
  }
  const len = type === 'vec2' ? 2 : 4;
  const arr =
    typeof value === 'number' ? Array(len).fill(value) : Array.from({ length: len }, (_, i) => Number(value[i] ?? 0));
  return `${type}(${arr.map(fmt).join(', ')})`;
}

function formatWgslLiteral(type: FxParamType, value: FxParamValue): string {
  const fmt = (n: number) => (Number.isInteger(n) ? `${n}.0f` : `${n}f`);
  if (type === 'f32') {
    const v = typeof value === 'number' ? value : Number(value[0] ?? 0);
    return fmt(v);
  }
  const len = type === 'vec2' ? 2 : 4;
  const arr =
    typeof value === 'number' ? Array(len).fill(value) : Array.from({ length: len }, (_, i) => Number(value[i] ?? 0));
  return `${type}<f32>(${arr.map(fmt).join(', ')})`;
}

function isPlainOptionsObject(v: unknown): v is Record<string, FxArg> {
  if (!v || typeof v !== 'object') return false;
  if (Array.isArray(v) || isFxChain(v) || isFxParamRef(v) || isFxOptionsArg(v) || isFxSourceRef(v)) return false;
  return true;
}

/**
 * Line a call's arguments up with `[...chainArgs, ...params, ...optionalChainArgs, ...textureArgs]`.
 * They are positional, and the last one may be an options object (`{ strokeWidth: 0.015 }`) that names
 * the rest: `.shade({ strokeWidth: 0.015 })`, `.ascii(12, { font: true })`.
 */
function resolveNodeArgs(def: FxPrimitiveDef, rawArgs: readonly FxArg[]): (FxArg | undefined)[] {
  const chainArgs = def.chainArgs ?? [];
  const optionalNames = (def.optionalChainArgs ?? []).map((c) => c.name);
  const textureNames = def.textureArgs ?? [];
  const isOptions = (v: unknown) => isFxOptionsArg(v) || isPlainOptionsObject(v);
  const misplaced = rawArgs.findIndex((arg, i) => i < rawArgs.length - 1 && isOptions(arg));
  if (misplaced !== -1) {
    throw new Error(`An options object goes last in "${def.name}(...)", after the arguments given by position.`);
  }
  const last = rawArgs[rawArgs.length - 1];
  if (!isOptions(last)) return [...rawArgs];

  const entries = isFxOptionsArg(last) ? last.entries : (last as Record<string, FxArg>);
  const slots = [...chainArgs, ...def.params.map((p) => p.name), ...optionalNames, ...textureNames];
  const resolved: (FxArg | undefined)[] = new Array(slots.length).fill(undefined);
  const positional = rawArgs.length - 1;
  for (let i = 0; i < positional; i++) resolved[i] = rawArgs[i];
  for (const [key, value] of Object.entries(entries)) {
    const slot = slots.indexOf(key);
    if (slot === -1) {
      throw new Error(
        `Unknown option "${key}" for primitive "${def.name}". Valid options: ${slots.join(', ') || '(none)'}.`,
      );
    }
    if (slot < positional) {
      throw new Error(`"${key}" of "${def.name}" is given twice: by position and in the options.`);
    }
    resolved[slot] = value;
  }
  return resolved;
}

function inferDomain(node: FxNode, registry: FxPrimitiveRegistry): FxDomain {
  if (isTargetSrc(node)) return 'V4Field2D';
  const upstreamDomain = node.upstream === null ? null : inferDomain(node.upstream, registry);
  const def = registry.get(node.primitive, upstreamDomain);
  if (!def) {
    throw new Error(`Unable to resolve primitive "${node.primitive}" for input domain "${String(upstreamDomain)}".`);
  }
  return getPrimitiveOutputDomain(def);
}

function resolveNodeDef(node: FxNode, registry: FxPrimitiveRegistry): FxPrimitiveDef {
  const upstreamDomain = node.upstream === null ? null : inferDomain(node.upstream, registry);
  const def = registry.get(node.primitive, upstreamDomain);
  if (!def) {
    throw new Error(`Unable to resolve primitive "${node.primitive}" for input domain "${String(upstreamDomain)}".`);
  }
  return def;
}

function domainMismatchHint(received: FxDomain): string {
  if (received === 'Sdf2D') return ' Add a 2D SDF bridge such as .shade(), .fill(), or .stroke() first.';
  if (received === 'SField2D') return ' Convert scalar fields first (e.g. .heightmapNormal().normalColor()).';
  if (received === 'V3Field2D') return ' Shade the vector field first (e.g. .normalColor() or .lambert()).';
  if (received === 'Sdf3D') return ' Raymarch the 3D SDF first (e.g. .sphereMarch() / .march()).';
  if (received === 'SField3D' || received === 'V4Field3D') return ' Render the 3D field first (e.g. .volumeMarch()).';
  if (received === 'V2Field2D' || received === 'V3Field3D')
    return ' Vector fields are not drawable; pass them to .warp() (e.g. osc().warp(curl2()) or sphereSdf().warp(curl3())).';
  return '';
}

function validateTree(node: FxNode, registry: FxPrimitiveRegistry, depth = 0): FxDomain {
  const misplaced = misplacedArrangeError(node.primitive, depth);
  if (misplaced) throw misplaced;
  const upstreamDomain: FxDomain | null =
    node.upstream === null ? null : validateTree(node.upstream, registry, depth + 1);

  const def = registry.get(node.primitive, upstreamDomain);
  if (!def) {
    const candidates = registry.listByName(node.primitive);
    if (candidates.length === 0) {
      throw new Error(`Unknown effect primitive "${node.primitive}" at step ${depth}. Did you register it in FxRegistry?`);
    }
    if (upstreamDomain === null) {
      const expected = candidates.map((c) => getPrimitiveInputDomainKey(c)).join(' | ');
      throw new Error(
        `Primitive "${node.primitive}" at step ${depth} requires an upstream source (${expected}) (e.g. start with fx.src()).`,
      );
    }
    if (candidates.every((c) => getPrimitiveInputDomainKey(c) === 'source')) {
      throw new Error(
        `Source primitive "${node.primitive}" at step ${depth} cannot follow another primitive ("${node.upstream!.primitive}").`,
      );
    }
    const expected = candidates.map((c) => getPrimitiveInputDomainKey(c)).join(' | ');
    throw new Error(
      `Domain mismatch at "${node.primitive}" (step ${depth}): received ${upstreamDomain}, expected ${expected}.${domainMismatchHint(upstreamDomain)}`,
    );
  }

  if (def.tier !== 'pixel' && def.tier !== 'neighborhood' && def.tier !== 'multipass') {
    throw new Error(`Primitive "${def.name}" has unsupported tier "${String(def.tier)}".`);
  }
  if (def.tier === 'multipass') {
    if (typeof def.expand !== 'function') {
      throw new Error(`Multipass primitive "${def.name}" is missing required expand() function.`);
    }
  } else {
    if (!def.category) {
      throw new Error(`Primitive "${def.name}" is missing required category.`);
    }
  }

  const resolvedArgs = resolveNodeArgs(def, node.args);
  const chainArgCount = def.chainArgs?.length ?? 0;
  for (let i = 0; i < chainArgCount; i++) {
    const arg = resolvedArgs[i];
    if (!isFxChain(arg)) {
      throw new Error(`Primitive "${def.name}" expects a chain for argument "${def.chainArgs![i]}".`);
    }
    const argDomain = validateTree(arg.node, registry, depth + 1);
    const expectedArgDomain: FxDomain = def.chainArgDomains?.[i] ?? 'V4Field2D';
    if (argDomain !== expectedArgDomain) {
      throw new Error(
        `Domain mismatch for argument "${def.chainArgs![i]}" of "${def.name}" (step ${depth}): received ${argDomain}, expected ${expectedArgDomain}.${domainMismatchHint(argDomain)}`,
      );
    }
  }

  const optionalStart = chainArgCount + def.params.length;
  (def.optionalChainArgs ?? []).forEach((opt, j) => {
    const arg = resolvedArgs[optionalStart + j];
    if (arg === undefined) return;
    if (!isFxChain(arg)) {
      throw new Error(`Primitive "${def.name}" expects a chain for option "${opt.name}".`);
    }
    const argDomain = validateTree(arg.node, registry, depth + 1);
    if (argDomain !== opt.domain) {
      throw new Error(
        `Domain mismatch for option "${opt.name}" of "${def.name}" (step ${depth}): received ${argDomain}, expected ${opt.domain}.${domainMismatchHint(argDomain)}`,
      );
    }
  });

  // Validate any remaining nested chain arguments (if any were passed beyond chainArgCount).
  for (let i = chainArgCount; i < optionalStart && i < resolvedArgs.length; i++) {
    const arg = resolvedArgs[i];
    if (isFxChain(arg)) {
      validateTree(arg.node, registry, depth + 1);
    }
  }

  return getPrimitiveOutputDomain(def);
}

interface ResolvedParamExpr {
  glsl: string;
  wgsl: string;
}

function resolveParamArg(
  def: FxPrimitiveDef,
  paramIdx: number,
  rawArg: unknown,
  state: PassBuildState,
): ResolvedParamExpr {
  const paramDef = def.params[paramIdx];
  let valueOrRef = rawArg === undefined ? paramDef.default : rawArg;

  if (typeof valueOrRef === 'string') {
    if (paramDef.enumValues) {
      const idx = paramDef.enumValues.indexOf(valueOrRef);
      if (idx === -1) {
        throw new Error(
          `Invalid value "${valueOrRef}" for "${def.name}.${paramDef.name}". Expected one of: ${paramDef.enumValues.join(', ')}.`,
        );
      }
      valueOrRef = idx;
    } else {
      throw new Error(`Unexpected string argument "${valueOrRef}" for "${def.name}.${paramDef.name}".`);
    }
  }

  if (paramDef.structural) {
    if (isFxParamRef(valueOrRef)) {
      throw new Error(`Structural parameter "${paramDef.name}" on "${def.name}" cannot be a dynamic fxParam().`);
    }
    if (isFxDynamicFn(valueOrRef)) {
      throw new Error(`Structural parameter "${paramDef.name}" on "${def.name}" cannot be a dynamic function.`);
    }
    const val = valueOrRef as FxParamValue;
    const glslLiteral = formatGlslLiteral(paramDef.type, val);
    const wgslLiteral = formatWgslLiteral(paramDef.type, val);
    state.structuralTokens.push(`${def.name}.${paramDef.name}=${glslLiteral}`);
    return { glsl: glslLiteral, wgsl: wgslLiteral };
  }

  let uniformName: string;
  let defaultVal: FxParamValue;
  if (isFxParamRef(valueOrRef)) {
    if (valueOrRef.type && valueOrRef.type !== paramDef.type) {
      throw new Error(
        `Parameter "${valueOrRef.name}" has type "${valueOrRef.type}", expected "${paramDef.type}" for "${def.name}.${paramDef.name}".`,
      );
    }
    uniformName = valueOrRef.name;
    defaultVal = valueOrRef.default;
  } else if (isFxDynamicFn(valueOrRef)) {
    uniformName = `p_dyn_${state.passIndex}_${state.autoParamCounter++}`;
    try {
      const sampled = valueOrRef({ time: 0 });
      defaultVal = sampled === undefined ? paramDef.default : sampled;
    } catch {
      defaultVal = paramDef.default;
    }
    state.dynamicBindings?.push({
      name: uniformName,
      type: paramDef.type,
      evaluate: valueOrRef,
    });
  } else {
    uniformName = `p_${state.passIndex}_${state.autoParamCounter++}`;
    defaultVal = valueOrRef as FxParamValue;
  }

  const existing = state.paramByName.get(uniformName);
  if (existing) {
    if (existing.type !== paramDef.type) {
      throw new Error(`Uniform name collision for "${uniformName}": "${existing.type}" vs "${paramDef.type}".`);
    }
  } else {
    const slot: FxParamSlot = {
      name: uniformName,
      type: paramDef.type,
      default: Array.isArray(defaultVal) ? [...defaultVal] : defaultVal,
    };
    state.paramByName.set(uniformName, slot);
    state.params.push(slot);
  }
  return { glsl: uniformName, wgsl: `fxUniforms.${uniformName}` };
}

interface DualExpr {
  glsl: string;
  wgsl: string;
}

interface HoistSignature {
  prefix: string;
  glslType: string;
  wgslType: string;
  glslCoordType: string;
  wgslCoordType: string;
  coordName: string;
}

function hoistSignatureForDomain(domain: FxDomain): HoistSignature {
  switch (domain) {
    case 'SField2D':
      return { prefix: 'fx_sfield', glslType: 'float', wgslType: 'f32', glslCoordType: 'vec2', wgslCoordType: 'vec2<f32>', coordName: 'uv' };
    case 'Sdf2D':
      return { prefix: 'fx_sdf2', glslType: 'float', wgslType: 'f32', glslCoordType: 'vec2', wgslCoordType: 'vec2<f32>', coordName: 'uv' };
    case 'V2Field2D':
      return { prefix: 'fx_v2field', glslType: 'vec2', wgslType: 'vec2<f32>', glslCoordType: 'vec2', wgslCoordType: 'vec2<f32>', coordName: 'uv' };
    case 'V3Field2D':
      return { prefix: 'fx_v3field', glslType: 'vec3', wgslType: 'vec3<f32>', glslCoordType: 'vec2', wgslCoordType: 'vec2<f32>', coordName: 'uv' };
    case 'V4Field2D':
      return { prefix: 'fx_v4field', glslType: 'vec4', wgslType: 'vec4<f32>', glslCoordType: 'vec2', wgslCoordType: 'vec2<f32>', coordName: 'uv' };
    case 'Sdf3D':
      return { prefix: 'fx_sdf_map', glslType: 'vec2', wgslType: 'vec2<f32>', glslCoordType: 'vec3', wgslCoordType: 'vec3<f32>', coordName: 'p' };
    case 'SField3D':
      return { prefix: 'fx_sfield3', glslType: 'float', wgslType: 'f32', glslCoordType: 'vec3', wgslCoordType: 'vec3<f32>', coordName: 'p' };
    case 'V3Field3D':
      return { prefix: 'fx_v3field3', glslType: 'vec3', wgslType: 'vec3<f32>', glslCoordType: 'vec3', wgslCoordType: 'vec3<f32>', coordName: 'p' };
    case 'V4Field3D':
      return { prefix: 'fx_v4field3', glslType: 'vec4', wgslType: 'vec4<f32>', glslCoordType: 'vec3', wgslCoordType: 'vec3<f32>', coordName: 'p' };
    default:
      throw new Error(`Subtree hoisting is not yet implemented for domain "${domain}".`);
  }
}

/** `src()` with nothing in it: the pass's own input (the stage picture, or the pass before). */
function isStageSrc(node: FxNode): boolean {
  return node.primitive === 'src' && node.upstream === null && node.args.length === 0;
}

const IMAGE_FITS = ['contain', 'cover', 'stretch'] as const;

/**
 * The function that reads image `name` with one fit, per backend. `r` is the image's proportions over
 * the frame's; outside the image there is nothing (transparent), so a shrunk or moved image does not
 * drag its edge pixels along. `uTexSize_<name>` is the runtime's (the image's size in pixels).
 */
function imageFitHelper(name: string, fit: (typeof IMAGE_FITS)[number]): { fn: string; glsl: string; wgsl: string } {
  const fn = `fx_image_${name}_${fit}`;
  // how far the image's own 0..1 reaches past the frame's, per axis
  const wide = fit === 'contain' ? ['1.0', 'r'] : ['1.0 / r', '1.0'];
  const tall = fit === 'contain' ? ['1.0 / r', '1.0'] : ['1.0', 'r'];
  const glslK = fit === 'stretch' ? 'vec2(1.0)' : `r > 1.0 ? vec2(${wide.join(', ')}) : vec2(${tall.join(', ')})`;
  const glsl = [
    `vec4 ${fn}(vec2 uv) {`,
    `  float r = (uTexSize_${name}.x / max(uTexSize_${name}.y, 1.0)) / (fx_resolution.x / max(fx_resolution.y, 1.0));`,
    `  vec2 k = ${glslK};`,
    '  vec2 p = (uv - 0.5) * k + 0.5;',
    '  vec2 inside = step(vec2(0.0), p) * step(p, vec2(1.0));',
    `  return fx_sample(${name}, p) * (inside.x * inside.y);`,
    '}',
  ].join('\n');
  const wgslK =
    fit === 'stretch'
      ? ['  let k = vec2<f32>(1.0);']
      : [
          `  var k = vec2<f32>(${tall.join(', ')});`,
          `  if (r > 1.0) { k = vec2<f32>(${wide.join(', ')}); }`,
        ];
  const wgsl = [
    `fn ${fn}(uv: vec2<f32>) -> vec4<f32> {`,
    `  let r = (fxUniforms.uTexSize_${name}.x / max(fxUniforms.uTexSize_${name}.y, 1.0)) / (fxUniforms.fx_resolution.x / max(fxUniforms.fx_resolution.y, 1.0));`,
    ...wgslK,
    '  let p = (uv - vec2<f32>(0.5)) * k + vec2<f32>(0.5);',
    '  let inside = step(vec2<f32>(0.0), p) * step(p, vec2<f32>(1.0));',
    `  return fx_sample_${name}(p) * (inside.x * inside.y);`,
    '}',
  ].join('\n');
  return { fn, glsl, wgsl };
}

/**
 * `src(s0)`: the script's image or video (the shader is the same for both), whole and in its own proportions, centred in the frame ('contain').
 * `src(s0, 'cover')` fills the frame and cuts what sticks out; `src(s0, 'stretch')` ignores the proportions.
 */
function emitImageSource(node: FxNode, uvExpr: DualExpr, state: PassBuildState): DualExpr {
  const [source, fitArg] = node.args;
  if (node.args.length > 2 || !isFxSourceRef(source)) {
    throw new Error("src() takes nothing (the stage picture) or a source: s0.initImage(url) or s0.initVideo(url), then src(s0).");
  }
  const fit = fitArg === undefined ? 'contain' : IMAGE_FITS.find((f) => f === fitArg);
  if (!fit) {
    throw new Error("src(s0, fit): fit is 'contain', 'cover' or 'stretch'.");
  }
  const name = source.__fxSource;
  if (!source.image && !source.video) {
    throw new Error(`src(${name}) has no picture yet: call ${name}.initImage(url) or ${name}.initVideo(url) first.`);
  }
  state.sources[name] = source.video ? { video: source.video } : { image: source.image! };
  if (!state.textures.includes(name)) state.textures.push(name);
  state.structuralTokens.push(`src:${name}:${fit}`);
  const helper = imageFitHelper(name, fit);
  if (!state.glslSnippets.includes(helper.glsl)) state.glslSnippets.push(helper.glsl);
  if (!state.wgslSnippets.includes(helper.wgsl)) state.wgslSnippets.push(helper.wgsl);
  return { glsl: `${helper.fn}(${uvExpr.glsl})`, wgsl: `${helper.fn}(${uvExpr.wgsl})` };
}

function emitNodeDual(
  node: FxNode,
  uvExpr: DualExpr,
  registry: FxPrimitiveRegistry,
  state: PassBuildState,
): DualExpr {
  if (node.primitive === 'src' && node.upstream === null && node.args.length > 0) {
    return emitImageSource(node, uvExpr, state);
  }
  if (isTargetSrc(node)) {
    const target = node.args[0] as string;
    const name = `fx_arg_${target}`;
    if (!state.textures.includes(name)) state.textures.push(name);
    state.targetInputs[name] = target;
    state.structuralTokens.push(`target:${target}`);
    return { glsl: `fx_sample(${name}, ${uvExpr.glsl})`, wgsl: `fx_sample_${name}(${uvExpr.wgsl})` };
  }
  const def = resolveNodeDef(node, registry);
  if (def.tier === 'multipass') {
    // a colour chain given as an argument is drawn to a target first (compileFxInternal); what is left is a chain of another kind
    throw new Error(`Multipass primitive "${def.name}" cannot be nested inside a pixel combine expression.`);
  }
  const domainKey = `${def.name}@${getPrimitiveInputDomainKey(def)}`;
  if (!state.usedPrimitives.has(domainKey)) {
    state.usedPrimitives.add(domainKey);
    // One function can serve several domains (a 2D coordinate op on colour, scalar fields and 2D SDFs):
    // emit its source once.
    const glsl = def.glsl?.trim();
    const wgsl = def.wgsl?.trim();
    if (glsl && !state.glslSnippets.includes(glsl)) state.glslSnippets.push(glsl);
    if (wgsl) {
      if (!state.wgslSnippets.includes(wgsl)) state.wgslSnippets.push(wgsl);
    } else if (!def.emitBridge) state.allHaveWgsl = false;
  }

  const resolvedArgs = resolveNodeArgs(def, node.args);
  const chainArgCount = def.chainArgs?.length ?? 0;
  const chainExprs: DualExpr[] = [];
  for (let i = 0; i < chainArgCount; i++) {
    const arg = resolvedArgs[i];
    if (!isFxChain(arg)) {
      throw new Error(`Primitive "${def.name}" expects a chain for argument "${def.chainArgs![i]}".`);
    }
    chainExprs.push(emitNodeDual(arg.node, uvExpr, registry, state));
  }

  const paramExprs: ResolvedParamExpr[] = [];
  for (let i = 0; i < def.params.length; i++) {
    paramExprs.push(resolveParamArg(def, i, resolvedArgs[chainArgCount + i], state));
  }

  const optionalChains: Record<string, DualExpr> = {};
  (def.optionalChainArgs ?? []).forEach((opt, j) => {
    const arg = resolvedArgs[chainArgCount + def.params.length + j];
    if (isFxChain(arg)) optionalChains[opt.name] = emitNodeDual(arg.node, uvExpr, registry, state);
  });
  if (Object.keys(optionalChains).length && !def.emitBridge) {
    throw new Error(`Primitive "${def.name}" declares optionalChainArgs but has no emitBridge.`);
  }

  state.structuralTokens.push(domainKey);

  if (def.hoistUpstream && def.emitBridge) {
    const upstreamNode = node.upstream!;
    const upstreamDomain = inferDomain(upstreamNode, registry);
    const sig = hoistSignatureForDomain(upstreamDomain);
    const id = state.hoistCounter++;
    const upstreamFn = `${sig.prefix}_${id}`;
    const upExpr = emitNodeDual(upstreamNode, { glsl: sig.coordName, wgsl: sig.coordName }, registry, state);

    state.hoistedGlsl.push(
      `${sig.glslType} ${upstreamFn}(${sig.glslCoordType} ${sig.coordName}) {\n  return ${upExpr.glsl};\n}`,
    );
    state.hoistedWgsl.push(
      `fn ${upstreamFn}(${sig.coordName}: ${sig.wgslCoordType}) -> ${sig.wgslType} {\n  return ${upExpr.wgsl};\n}`,
    );

    const bridged = def.emitBridge({
      id,
      upstreamFn,
      uvGlsl: uvExpr.glsl,
      uvWgsl: uvExpr.wgsl,
      glslParams: paramExprs.map((p) => p.glsl),
      wgslParams: paramExprs.map((p) => p.wgsl),
      optionalChains,
    });
    if (bridged.glslHelper) state.hoistedGlsl.push(bridged.glslHelper.trim());
    if (bridged.wgslHelper) state.hoistedWgsl.push(bridged.wgslHelper.trim());
    return { glsl: bridged.glslExpr, wgsl: bridged.wgslExpr };
  }

  const fnName = def.fnName ?? `fx_prim_${def.name}`;
  const glslParams = paramExprs.length ? `, ${paramExprs.map((p) => p.glsl).join(', ')}` : '';
  const wgslParams = paramExprs.length ? `, ${paramExprs.map((p) => p.wgsl).join(', ')}` : '';

  if (def.tier === 'neighborhood' || def.category === 'source') {
    return {
      glsl: `${fnName}(${uvExpr.glsl}${glslParams})`,
      wgsl: `${fnName}(${uvExpr.wgsl}${wgslParams})`,
    };
  }
  if (def.category === 'coord') {
    const nextUv: DualExpr = {
      glsl: `${fnName}(${uvExpr.glsl}${glslParams})`,
      wgsl: `${fnName}(${uvExpr.wgsl}${wgslParams})`,
    };
    return emitNodeDual(node.upstream!, nextUv, registry, state);
  }
  if (def.category === 'color') {
    const colorExpr = emitNodeDual(node.upstream!, uvExpr, registry, state);
    return {
      glsl: `${fnName}(${colorExpr.glsl}, ${uvExpr.glsl}${glslParams})`,
      wgsl: `${fnName}(${colorExpr.wgsl}, ${uvExpr.wgsl}${wgslParams})`,
    };
  }
  if (def.category === 'combine') {
    const colorExpr = emitNodeDual(node.upstream!, uvExpr, registry, state);
    return {
      glsl: `${fnName}(${colorExpr.glsl}, ${chainExprs.map((c) => c.glsl).join(', ')}${glslParams})`,
      wgsl: `${fnName}(${colorExpr.wgsl}, ${chainExprs.map((c) => c.wgsl).join(', ')}${wgslParams})`,
    };
  }
  // combineCoord: X.f(Y, ...)(uv) = X(f(uv, Y(uv), ...))
  const nextUv: DualExpr = {
    glsl: `${fnName}(${uvExpr.glsl}, ${chainExprs.map((c) => c.glsl).join(', ')}${glslParams})`,
    wgsl: `${fnName}(${uvExpr.wgsl}, ${chainExprs.map((c) => c.wgsl).join(', ')}${wgslParams})`,
  };
  return emitNodeDual(node.upstream!, nextUv, registry, state);
}

function buildPassFromNode(
  node: FxNode,
  passIndex: number,
  inputTarget: string,
  outputTarget: string,
  registry: FxPrimitiveRegistry,
  emitWgsl: boolean,
  dynamicBindings: FxDynamicBinding[] | undefined,
  sources: Record<string, FxTextureDesc>,
): FxPassDesc {
  const state: PassBuildState = {
    textures: [],
    sources,
    targetInputs: {},
    passIndex,
    usedPrimitives: new Set(),
    glslSnippets: [],
    wgslSnippets: [],
    hoistedGlsl: [],
    hoistedWgsl: [],
    hoistCounter: 0,
    allHaveWgsl: true,
    params: [],
    paramByName: new Map(),
    autoParamCounter: 0,
    structuralTokens: [],
    dynamicBindings,
  };

  const bodyExpr = emitNodeDual(node, { glsl: 'uv', wgsl: 'uv' }, registry, state);
  // Intermediate primitives stay in unbounded HDR float; clamp once at the final screen output (#160).
  const finalGlsl = outputTarget === 'screen' ? `clamp(${bodyExpr.glsl}, vec4(0.0), vec4(1.0))` : bodyExpr.glsl;
  const finalWgsl = outputTarget === 'screen' ? `clamp(${bodyExpr.wgsl}, vec4<f32>(0.0), vec4<f32>(1.0))` : bodyExpr.wgsl;
  const glsl = [
    ...state.glslSnippets,
    ...state.hoistedGlsl,
    '',
    'vec4 fx_main(vec2 uv) {',
    `  return ${finalGlsl};`,
    '}',
  ]
    .filter((s, idx, arr) => !(s === '' && idx === 0) && !(s === '' && arr[idx - 1] === ''))
    .join('\n');

  const wgsl =
    emitWgsl && state.allHaveWgsl && (state.wgslSnippets.length > 0 || state.hoistedWgsl.length > 0)
      ? [
          ...state.wgslSnippets,
          ...state.hoistedWgsl,
          '',
          'fn fx_main(uv: vec2<f32>) -> vec4<f32> {',
          `  return ${finalWgsl};`,
          '}',
        ]
          .filter((s, idx, arr) => !(s === '' && idx === 0) && !(s === '' && arr[idx - 1] === ''))
          .join('\n')
      : undefined;

  const keySig = JSON.stringify({
    structure: state.structuralTokens,
    params: state.params.map((p) => [p.name, p.type]),
    textures: state.textures,
    inputTarget,
    outputTarget,
  });

  return {
    key: hashKey(keySig),
    glsl,
    ...(wgsl ? { wgsl } : {}),
    resources: {
      params: state.params,
      textures: state.textures,
    },
    inputs: { fx_input: inputTarget, ...Object.fromEntries(state.textures.map((name) => [name, state.targetInputs[name] ?? `$tex:${name}`])) },
    output: outputTarget,
  };
}

/** Linearize a chain's spine `[rootSource, step1, step2, ...]` for segmentation / `noFusion`. */
function flattenSpine(node: FxNode): FxNode[] {
  const out: FxNode[] = [];
  let cur: FxNode | null = node;
  while (cur) {
    out.push(cur);
    cur = cur.upstream;
  }
  return out.reverse();
}

function isBareSrc(node: FxNode | null): boolean {
  return node !== null && isStageSrc(node);
}

function buildExpandContext(
  def: FxPrimitiveDef,
  step: FxNode,
  inputTarget: string,
  prefix: string,
  dynamicBindings?: FxDynamicBinding[],
): FxExpandContext {
  const params: Record<string, FxParamValue> = {};
  const paramNames: Record<string, string> = {};
  const resolvedArgs = resolveNodeArgs(def, step.args);
  for (let i = 0; i < def.params.length; i++) {
    const paramDef = def.params[i];
    const rawArg = resolvedArgs[i];
    if (paramDef.structural) {
      if (isFxParamRef(rawArg)) {
        throw new Error(`Structural parameter "${paramDef.name}" on "${def.name}" cannot be a dynamic fxParam().`);
      }
      if (isFxDynamicFn(rawArg)) {
        throw new Error(`Structural parameter "${paramDef.name}" on "${def.name}" cannot be a dynamic function.`);
      }
    }
    if (isFxParamRef(rawArg)) {
      if (rawArg.type && rawArg.type !== paramDef.type) {
        throw new Error(
          `Parameter "${rawArg.name}" has type "${rawArg.type}", expected "${paramDef.type}" for "${def.name}.${paramDef.name}".`,
        );
      }
      params[paramDef.name] = Array.isArray(rawArg.default) ? [...rawArg.default] : rawArg.default;
      paramNames[paramDef.name] = rawArg.name;
    } else if (isFxDynamicFn(rawArg)) {
      const uniformName = `p_${prefix}_${paramDef.name}`;
      let defaultVal: FxParamValue;
      try {
        const sampled = rawArg({ time: 0 });
        defaultVal = sampled === undefined ? paramDef.default : sampled;
      } catch {
        defaultVal = paramDef.default;
      }
      params[paramDef.name] = Array.isArray(defaultVal) ? [...defaultVal] : defaultVal;
      paramNames[paramDef.name] = uniformName;
      dynamicBindings?.push({
        name: uniformName,
        type: paramDef.type,
        evaluate: rawArg,
      });
    } else {
      const val = rawArg === undefined ? paramDef.default : (rawArg as FxParamValue);
      params[paramDef.name] = Array.isArray(val) ? [...val] : val;
      paramNames[paramDef.name] = `p_${prefix}_${paramDef.name}`;
    }
  }
  const textures: Record<string, string> = {};
  const firstTexture = def.params.length + (def.optionalChainArgs?.length ?? 0);
  (def.textureArgs ?? []).forEach((argName, i) => {
    // unknown: the JS API may hand over a real boolean, which FxArg does not list
    const rawArg: unknown = resolvedArgs[firstTexture + i];
    // `false`: none. A script's booleans arrive as 0 and 1 (frame.ts turns them into numbers).
    if (rawArg === undefined || rawArg === false || rawArg === 0) return;
    if (rawArg === true || rawArg === 1) {
      // the primitive's built-in texture, which the runtime knows by this name and loads by itself
      textures[argName] = `fx_${def.name}_${argName}`;
      return;
    }
    if (typeof rawArg !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(rawArg)) {
      throw new Error(
        `Texture "${argName}" on "${def.name}" must be true (the built-in one) or the name the host supplies it under, e.g. '${argName}'.`,
      );
    }
    textures[argName] = rawArg;
  });
  return { inputTarget, prefix, params, paramNames, textures };
}

function clonePassDesc(pass: FxPassDesc, emitWgsl: boolean): FxPassDesc {
  return {
    key: pass.key,
    glsl: pass.glsl,
    ...(emitWgsl && pass.wgsl ? { wgsl: pass.wgsl } : {}),
    resources: {
      params: pass.resources.params.map((p) => ({
        name: p.name,
        type: p.type,
        default: Array.isArray(p.default) ? [...p.default] : p.default,
      })),
      textures: [...pass.resources.textures],
    },
    inputs: { ...pass.inputs },
    output: pass.output,
  };
}

/**
 * Compile an `FxChain` into a JSON-safe `FxPassList` (emitting both GLSL and WGSL when available).
 * Pure pixel chains (and `neighborhood` nodes directly on `fx.src()`) fuse into a single pass
 * unless `noFusion: true` is passed, a `neighborhood` node follows upstream transforms, or a
 * `multipass` node expands into a multi-pass subgraph.
 */
export function compileFx(chain: FxChain, options: CompileFxOptions = {}): FxPassList {
  if (isArrangedChain(chain)) {
    throw new Error('stitch() compiles to one pass list per scene: use compileFxLive() / compileFxSource().');
  }
  return compileFxInternal(chain, options, undefined);
}

/**
 * Compile an `FxChain` and also extract per-frame dynamic function bindings (`() => time`, `({ time, kick }) => ...`)
 * so the JSON-safe `passList` stays pure while live coding expressions update uniforms automatically every frame.
 */
export function compileFxLive(chain: FxChain, options: CompileFxOptions = {}): CompiledFxLive {
  if (isArrangedChain(chain)) {
    const arrangement = compileArrangement(chain, (scene) => compileFlatLive(scene, options));
    const first = arrangement.scenes[0].live;
    return { passList: first.passList, bindings: first.bindings, apply: first.apply, arrangement };
  }
  return compileFlatLive(chain, options);
}

function compileFlatLive(chain: FxChain, options: CompileFxOptions): CompiledFxLive {
  const bindings: FxDynamicBinding[] = [];
  const passList = compileFxInternal(chain, options, bindings);
  return {
    passList,
    bindings,
    apply(target, ctx) {
      for (const b of bindings) {
        const val = b.evaluate(ctx);
        if (val !== undefined) target.set(b.name, val);
      }
    },
  };
}

function compileFxInternal(
  chain: FxChain,
  options: CompileFxOptions,
  dynamicBindings?: FxDynamicBinding[],
): FxPassList {
  const registry = options.registry ?? FxRegistry;
  const finalDomain = validateTree(chain.node, registry);
  if (finalDomain !== 'V4Field2D') {
    throw new Error(
      `Chain output domain must be V4Field2D (Color2D), got ${finalDomain}.${domainMismatchHint(finalDomain)}`,
    );
  }

  const emitWgsl = options.targets?.wgsl !== false;

  const targets: Record<string, FxTargetDesc> = {};
  const passes: FxPassDesc[] = [];
  const sources: Record<string, FxTextureDesc> = {};
  const srcNode: FxNode = { primitive: 'src', upstream: null, args: [] };
  let tempCounter = 0;
  let mpCounter = 0;

  const hasMultipass = (node: FxNode): boolean => {
    for (let cur: FxNode | null = node; cur; cur = cur.upstream) {
      if (!isTargetSrc(cur) && !(cur.primitive === 'src' && cur.upstream === null) && resolveNodeDef(cur, registry).tier === 'multipass') return true;
    }
    return false;
  };

  /**
   * `node` with each colour chain among its arguments that needs passes of its own drawn (the passes are
   * added here, before the ones that read them) and replaced by a read of its target.
   */
  const drawArguments = (node: FxNode): FxNode => {
    if (isTargetSrc(node)) return node;
    const upstream = node.upstream ? drawArguments(node.upstream) : null;
    let changed = upstream !== node.upstream;
    const args = node.args.map((arg) => {
      if (!isFxChain(arg)) return arg;
      if (hasMultipass(arg.node) && inferDomain(arg.node, registry) === 'V4Field2D') {
        changed = true;
        return createChain({ primitive: TARGET_SRC, upstream: null, args: [drawChain(arg.node, false)] });
      }
      const next = drawArguments(arg.node);
      if (next === arg.node) return arg;
      changed = true;
      return createChain(next);
    });
    return changed ? { primitive: node.primitive, upstream, args } : node;
  };

  /** Adds the passes that draw `root`'s chain: to the screen, or to a target, whose name it gives. */
  const drawChain = (root: FxNode, toScreen: boolean): string => {
    const spine = flattenSpine(drawArguments(root));
    let currentTarget = '$source';
    let pendingNode: FxNode = spine[0];

    const materializePending = () => {
      if (isBareSrc(pendingNode)) return;
      const outTarget = `t_${tempCounter++}`;
      targets[outTarget] = { format: 'rgba8', scale: 1 };
      passes.push(buildPassFromNode(pendingNode, passes.length, currentTarget, outTarget, registry, emitWgsl, dynamicBindings, sources));
      currentTarget = outTarget;
      pendingNode = srcNode;
    };

    for (let i = 1; i < spine.length; i++) {
      const step = spine[i];
      const pendingDomain = inferDomain(pendingNode, registry);
      const def = registry.get(step.primitive, pendingDomain)!;

      if (def.tier === 'multipass') {
        materializePending();
        const prefix = `mp${mpCounter++}`;
        const ctx = buildExpandContext(def, step, currentTarget, prefix, dynamicBindings);
        const sub = def.expand!(ctx);
        for (const [tName, tDesc] of Object.entries(sub.targets)) {
          targets[tName] = { ...tDesc };
        }
        for (const subPass of sub.passes) {
          passes.push(clonePassDesc(subPass, emitWgsl));
        }
        currentTarget = sub.result;
        pendingNode = srcNode;
      } else if (def.tier === 'neighborhood' && !isBareSrc(pendingNode)) {
        materializePending();
        pendingNode = {
          primitive: step.primitive,
          upstream: srcNode,
          args: step.args,
        };
      } else if (options.noFusion && !isBareSrc(pendingNode) && pendingDomain === 'V4Field2D') {
        materializePending();
        pendingNode = {
          primitive: step.primitive,
          upstream: srcNode,
          args: step.args,
        };
      } else {
        pendingNode = {
          primitive: step.primitive,
          upstream: pendingNode,
          args: step.args,
        };
      }
    }

    if (!toScreen) {
      materializePending();
      return currentTarget;
    }
    if (!isBareSrc(pendingNode) || passes.length === 0) {
      passes.push(buildPassFromNode(pendingNode, passes.length, currentTarget, 'screen', registry, emitWgsl, dynamicBindings, sources));
    } else {
      const lastPass = passes[passes.length - 1];
      const targetDesc = targets[currentTarget];
      if (lastPass.output === currentTarget && !targetDesc?.feedback) {
        clampPassForScreen(lastPass);
        delete targets[currentTarget];
      } else {
        passes.push(buildPassFromNode(srcNode, passes.length, currentTarget, 'screen', registry, emitWgsl, dynamicBindings, sources));
      }
    }
    return 'screen';
  };

  drawChain(chain.node, true);

  return {
    version: 1,
    targets,
    passes,
    output: 'screen',
    ...(Object.keys(sources).length > 0 ? { textures: sources } : {}),
  };
}

/** Promote a tail intermediate pass to final `'screen'` output and wrap its `fx_main` return in `[0, 1]` clamp (#160). */
function clampPassForScreen(pass: FxPassDesc): void {
  pass.output = 'screen';
  pass.key = hashKey(`${pass.key}:screen`);
  pass.glsl = pass.glsl.replace(
    /(vec4\s+fx_main\s*\([^)]*\)\s*\{\s*return\s+)([\s\S]*?)(;\s*\}\s*)$/,
    '$1clamp($2, vec4(0.0), vec4(1.0))$3',
  );
  if (pass.wgsl) {
    pass.wgsl = pass.wgsl.replace(
      /(fn\s+fx_main\s*\([^)]*\)\s*->\s*vec4<f32>\s*\{\s*return\s+)([\s\S]*?)(;\s*\}\s*)$/,
      '$1clamp($2, vec4<f32>(0.0), vec4<f32>(1.0))$3',
    );
  }
}

function spliceSource(node: FxNode, replacement: FxNode): FxNode {
  if (node.upstream === null) {
    return isStageSrc(node) ? replacement : node;
  }
  return {
    primitive: node.primitive,
    upstream: spliceSource(node.upstream, replacement),
    args: node.args,
  };
}

/**
 * Fuse an ordered list of independent chains `[A, B, C]` into a single `FxPassList`
 * by connecting each chain's `fx.src()` root to the preceding chain's output.
 */
export function compileFxStack(chains: readonly FxChain[], options: CompileFxOptions = {}): FxPassList {
  if (chains.length === 0) {
    throw new Error('compileFxStack() requires at least one chain.');
  }
  let combined = chains[0].node;
  for (let i = 1; i < chains.length; i++) {
    combined = spliceSource(chains[i].node, combined);
  }
  return compileFx(createChain(combined), options);
}
