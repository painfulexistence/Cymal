import { FxRegistry } from './compiler';
import { registerBuiltinPrimitives } from './primitives';

// Auto-register built-in clean-room primitives on the default global registry.
registerBuiltinPrimitives(FxRegistry);

export * from './types';
export * from './compiler';
export * from './primitives';
