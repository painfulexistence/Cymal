/**
 * Cymal's one `AudioContext`. The app owns it and hands it to the audio engine, the way pixi-effect runs
 * on the app's renderer, so anything else that plays sound later shares its unlock, its iOS reconnect
 * and its clock.
 *
 * `latencyHint: 'playback'`: the engine schedules a pattern ~150 ms ahead (the Cyclist's latency) anyway,
 * so a lower-latency output would not make an edit sound sooner, while the larger buffer costs less CPU
 * and battery on phones.
 *
 * One per page, kept across remounts: Superdough boots once per page and refuses a second context.
 */
let shared: AudioContext | null = null;

export function getSharedAudioContext(): AudioContext {
  shared ??= new AudioContext({ latencyHint: 'playback' });
  return shared;
}
