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
} from '../types';
import { compileArrangement, isArrangedChain, misplacedArrangeError, type FxArrangement } from './arrange';
import { hashKey } from './hash';
import {
  createChain,
  isFxChain,
  isFxDynamicFn,
  isFxOptionsArg,
  isFxParamRef,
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
   * Set when the script starts with `stitch(...)`: one compiled scene per `scene()`, each with the shared
   * tail. `passList` / `bindings` / `apply` above are then the first scene's; drive the rest with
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
  if (Array.isArray(v) || isFxChain(v) || isFxParamRef(v) || isFxOptionsArg(v)) return false;
  return true;
}

/**
 * Expand a single options-object argument (`{ strokeWidth: 0.015 }`) into positional
 * `[...chainArgs, ...params, ...optionalChainArgs]` slots aligned with `def.chainArgs`, `def.params`
 * and `def.optionalChainArgs`.
 */
function resolveNodeArgs(def: FxPrimitiveDef, rawArgs: readonly FxArg[]): (FxArg | undefined)[] {
  const chainArgs = def.chainArgs ?? [];
  const chainArgCount = chainArgs.length;
  const optionalNames = (def.optionalChainArgs ?? []).map((c) => c.name);
  if (rawArgs.length === 1 && (isFxOptionsArg(rawArgs[0]) || isPlainOptionsObject(rawArgs[0]))) {
    const entries = isFxOptionsArg(rawArgs[0]) ? rawArgs[0].entries : rawArgs[0];
    const resolved: (FxArg | undefined)[] = new Array(chainArgCount + def.params.length + optionalNames.length).fill(
      undefined,
    );
    const validKeys = [...chainArgs, ...def.params.map((p) => p.name), ...optionalNames];
    for (const [key, value] of Object.entries(entries)) {
      const chainIdx = chainArgs.indexOf(key);
      if (chainIdx !== -1) {
        resolved[chainIdx] = value;
        continue;
      }
      const paramIdx = def.params.findIndex((p) => p.name === key);
      if (paramIdx !== -1) {
        resolved[chainArgCount + paramIdx] = value;
        continue;
      }
      const optIdx = optionalNames.indexOf(key);
      if (optIdx !== -1) {
        resolved[chainArgCount + def.params.length + optIdx] = value;
        continue;
      }
      throw new Error(
        `Unknown option "${key}" for primitive "${def.name}". Valid options: ${validKeys.join(', ') || '(none)'}.`,
      );
    }
    return resolved;
  }
  return [...rawArgs];
}

function inferDomain(node: FxNode, registry: FxPrimitiveRegistry): FxDomain {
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

function emitNodeDual(
  node: FxNode,
  uvExpr: DualExpr,
  registry: FxPrimitiveRegistry,
  state: PassBuildState,
): DualExpr {
  const def = resolveNodeDef(node, registry);
  if (def.tier === 'multipass') {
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
  dynamicBindings?: FxDynamicBinding[],
): FxPassDesc {
  const state: PassBuildState = {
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
  const glsl = [
    ...state.glslSnippets,
    ...state.hoistedGlsl,
    '',
    'vec4 fx_main(vec2 uv) {',
    `  return ${bodyExpr.glsl};`,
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
          `  return ${bodyExpr.wgsl};`,
          '}',
        ]
          .filter((s, idx, arr) => !(s === '' && idx === 0) && !(s === '' && arr[idx - 1] === ''))
          .join('\n')
      : undefined;

  const keySig = JSON.stringify({
    structure: state.structuralTokens,
    params: state.params.map((p) => [p.name, p.type]),
    inputTarget,
    outputTarget,
  });

  return {
    key: hashKey(keySig),
    glsl,
    ...(wgsl ? { wgsl } : {}),
    resources: {
      params: state.params,
      textures: [],
    },
    inputs: { fx_input: inputTarget },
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
  return node !== null && node.primitive === 'src' && node.upstream === null;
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
  return { inputTarget, prefix, params, paramNames };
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

  const spine = flattenSpine(chain.node);
  const targets: Record<string, FxTargetDesc> = {};
  const passes: FxPassDesc[] = [];
  const srcNode: FxNode = { primitive: 'src', upstream: null, args: [] };

  let currentTarget = '$source';
  let pendingNode: FxNode = spine[0];
  let tempCounter = 0;
  let mpCounter = 0;

  const materializePending = () => {
    if (isBareSrc(pendingNode)) return;
    const outTarget = `t_${tempCounter++}`;
    targets[outTarget] = { format: 'rgba8', scale: 1 };
    passes.push(buildPassFromNode(pendingNode, passes.length, currentTarget, outTarget, registry, emitWgsl, dynamicBindings));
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

  if (!isBareSrc(pendingNode) || passes.length === 0) {
    passes.push(buildPassFromNode(pendingNode, passes.length, currentTarget, 'screen', registry, emitWgsl, dynamicBindings));
  } else {
    const lastPass = passes[passes.length - 1];
    const targetDesc = targets[currentTarget];
    if (lastPass.output === currentTarget && !targetDesc?.feedback) {
      lastPass.output = 'screen';
      delete targets[currentTarget];
    } else {
      passes.push(buildPassFromNode(srcNode, passes.length, currentTarget, 'screen', registry, emitWgsl, dynamicBindings));
    }
  }

  return {
    version: 1,
    targets,
    passes,
    output: 'screen',
  };
}

function spliceSource(node: FxNode, replacement: FxNode): FxNode {
  if (node.upstream === null) {
    return node.primitive === 'src' ? replacement : node;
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
