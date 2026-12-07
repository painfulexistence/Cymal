import type { IAudioEngine, StrudelAdapterOptions } from '@cymal/audio';
import { StrudelAdapter } from './StrudelAdapter';

export * from '@cymal/audio';
export { StrudelAdapter } from './StrudelAdapter';

/** Create a pure Strudel live-coding audio engine instance. */
export function createAudioEngine(options?: StrudelAdapterOptions): IAudioEngine {
  return new StrudelAdapter(options);
}
