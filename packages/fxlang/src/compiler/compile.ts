import type {
  FxExpandContext,
  FxPassDesc,
  FxPassList,
  FxParamSlot,
  FxParamType,
  FxParamValue,
  FxPrimitiveDef,
  FxTargetDesc,
} from '../types';
import { hashKey } from './hash';
import {
  createChain,
  isFxChain,
  isFxDynamicFn,
  isFxParamRef,
  type FxChain,
  type FxDynamicFn,
  type FxEvalContext,
  type FxNode,
} from './ir';
import { FxRegistry, type FxPrimitiveRegistry } from './registry';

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
}

interface PassBuildState {
  passIndex: number;
  usedPrimitives: Set<string>;
  glslSnippets: string[];
  wgslSnippets: string[];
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

function validateTree(node: FxNode, registry: FxPrimitiveRegistry, depth = 0): void {
  const def = registry.get(node.primitive);
  if (!def) {
    throw new Error(`Unknown effect primitive "${node.primitive}" at step ${depth}. Did you register it in FxRegistry?`);
  }
  if (def.tier !== 'pixel' && def.tier !== 'neighborhood' && def.tier !== 'multipass') {
    throw new Error(`Primitive "${def.name}" has unsupported tier "${String(def.tier)}".`);
  }
  if (def.tier === 'multipass') {
    if (typeof def.expand !== 'function') {
      throw new Error(`Multipass primitive "${def.name}" is missing required expand() function.`);
    }
    if (node.upstream === null) {
      throw new Error(
        `Multipass primitive "${def.name}" at step ${depth} requires an upstream source (e.g. start with fx.src()).`,
      );
    }
    validateTree(node.upstream, registry, depth + 1);
  } else {
    if (!def.category) {
      throw new Error(`Primitive "${def.name}" is missing required category.`);
    }
    if (def.category === 'source') {
      if (node.upstream !== null) {
        throw new Error(
          `Source primitive "${def.name}" at step ${depth} cannot follow another primitive ("${node.upstream.primitive}").`,
        );
      }
    } else {
      if (node.upstream === null) {
        throw new Error(
          `Primitive "${def.name}" (${def.category}) at step ${depth} requires an upstream source (e.g. start with fx.src()).`,
        );
      }
      validateTree(node.upstream, registry, depth + 1);
    }
  }

  for (const arg of node.args) {
    if (isFxChain(arg)) {
      validateTree(arg.node, registry, depth + 1);
    }
  }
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
  const valueOrRef = rawArg === undefined ? paramDef.default : rawArg;

  if (paramDef.structural) {
    if (isFxParamRef(valueOrRef)) {
      throw new Error(`Structural parameter "${paramDef.name}" on "${def.name}" cannot be a dynamic fxParam().`);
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

function emitNodeDual(
  node: FxNode,
  uvExpr: DualExpr,
  registry: FxPrimitiveRegistry,
  state: PassBuildState,
): DualExpr {
  const def = registry.get(node.primitive)!;
  if (def.tier === 'multipass') {
    throw new Error(`Multipass primitive "${def.name}" cannot be nested inside a pixel combine expression.`);
  }
  if (!state.usedPrimitives.has(def.name)) {
    state.usedPrimitives.add(def.name);
    if (def.glsl) state.glslSnippets.push(def.glsl.trim());
    if (def.wgsl) state.wgslSnippets.push(def.wgsl.trim());
    else state.allHaveWgsl = false;
  }

  const chainArgCount = def.chainArgs?.length ?? 0;
  const chainExprs: DualExpr[] = [];
  for (let i = 0; i < chainArgCount; i++) {
    const arg = node.args[i];
    if (!isFxChain(arg)) {
      throw new Error(`Primitive "${def.name}" expects a chain for argument "${def.chainArgs![i]}".`);
    }
    chainExprs.push(emitNodeDual(arg.node, uvExpr, registry, state));
  }

  const paramExprs: ResolvedParamExpr[] = [];
  for (let i = 0; i < def.params.length; i++) {
    paramExprs.push(resolveParamArg(def, i, node.args[chainArgCount + i], state));
  }

  const fnName = `fx_prim_${def.name}`;
  const glslParams = paramExprs.length ? `, ${paramExprs.map((p) => p.glsl).join(', ')}` : '';
  const wgslParams = paramExprs.length ? `, ${paramExprs.map((p) => p.wgsl).join(', ')}` : '';
  state.structuralTokens.push(def.name);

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
    '',
    'vec4 fx_main(vec2 uv) {',
    `  return ${bodyExpr.glsl};`,
    '}',
  ]
    .filter((s, idx, arr) => !(s === '' && idx === 0) && !(s === '' && arr[idx - 1] === ''))
    .join('\n');

  const wgsl =
    emitWgsl && state.allHaveWgsl && state.wgslSnippets.length > 0
      ? [
          ...state.wgslSnippets,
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
  for (let i = 0; i < def.params.length; i++) {
    const paramDef = def.params[i];
    const rawArg = step.args[i];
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
  return compileFxInternal(chain, options, undefined);
}

/**
 * Compile an `FxChain` and also extract per-frame dynamic function bindings (`() => time`, `({ time, kick }) => ...`)
 * so the JSON-safe `passList` stays pure while live coding expressions update uniforms automatically every frame.
 */
export function compileFxLive(chain: FxChain, options: CompileFxOptions = {}): CompiledFxLive {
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
  validateTree(chain.node, registry);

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
    const def = registry.get(step.primitive)!;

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
    } else if (options.noFusion && !isBareSrc(pendingNode)) {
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
