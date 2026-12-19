import { declaredTempo, DEFAULT_BPM } from '@cymal/audio';

/** The BPM a code plays at before it has run: what it declares, else 120 (as the engine loads it). */
export function codeBpm(code: string): number {
  return declaredTempo(code)?.bpm ?? DEFAULT_BPM;
}
