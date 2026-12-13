export {
  compileArrangement,
  isArrangedChain,
  type FxArrangement,
  type FxSceneLive,
  type FxScenePosition,
} from './arrange';
export {
  compileFx,
  compileFxLive,
  compileFxStack,
  type CompiledFxLive,
  type CompileFxOptions,
  type FxDynamicBinding,
} from './compile';
export { golfSnippet, type GolfOptions, type GolfResult } from './golf';
export { hashKey } from './hash';
export {
  createChain,
  fx,
  fxOptions,
  fxParam,
  isFxChain,
  isFxDynamicFn,
  isFxOptionsArg,
  isFxParamRef,
  type FxArg,
  type FxBuilder,
  type FxBuilderBuiltins,
  type FxChain,
  type FxDynamicFn,
  type FxEvalContext,
  type FxNode,
  type FxOptionsArg,
  type FxParamInput,
  type FxParamRef,
} from './ir';
export {
  compileFxSource,
  FxParseError,
  parseFxProgram,
  parseFxSource,
  runSnippet,
  fxReservedNames,
  type FxProgram,
  type ParseFxOptions,
  type RunSnippetOptions,
  type SnippetMusicScope,
  type SnippetResult,
} from './parse';
export {
  FxPrimitiveRegistry,
  FxRegistry,
  getPrimitiveInputDomainKey,
  getPrimitiveOutputDomain,
  type FxDomainKey,
} from './registry';
