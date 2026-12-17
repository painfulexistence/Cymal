import type { IAudioEngine } from '@cymal/audio';
import type { StrudelEngineOptions } from './strudel';
import { StrudelEngine } from './StrudelEngine';

export * from '@cymal/audio';
export * from './strudel';
export { StrudelEngine } from './StrudelEngine';

/** Create a pure Strudel live-coding audio engine instance. */
export function createAudioEngine(options?: StrudelEngineOptions): IAudioEngine {
  return new StrudelEngine(options);
}
