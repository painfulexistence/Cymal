import type { IAudioEngine } from '@cymal/audio';
import type { StrudelAdapterOptions } from '@cymal/strudel';
import { StrudelAdapter } from './StrudelAdapter';

export * from '@cymal/audio';
export * from '@cymal/strudel';
export { StrudelAdapter } from './StrudelAdapter';

/** Create a pure Strudel live-coding audio engine instance. */
export function createAudioEngine(options?: StrudelAdapterOptions): IAudioEngine {
  return new StrudelAdapter(options);
}
