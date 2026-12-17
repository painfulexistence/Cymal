/**
 * One-shot samples (a shot, an impact, a UI click) on a context the caller owns, so they share its unlock,
 * its iOS reconnect (`keepAudioRunning`) and its clock with whatever else plays there. No module state: the
 * decode cache lives in the player, and the player never resumes or closes the context.
 */

export interface SamplePlayOptions {
  /** Linear gain (default 1). */
  volume?: number;
  /** Playback rate (default 1). */
  rate?: number;
}

export class SamplePlayer {
  private readonly ctx: BaseAudioContext;
  private readonly output: AudioNode;
  /** Samples by URL, once decoded; `null` when the file failed to load. */
  private readonly buffers = new Map<string, AudioBuffer | null>();
  private readonly loading = new Map<string, Promise<AudioBuffer | null>>();

  /** Plays into `output` (default: the context's destination). */
  constructor(ctx: BaseAudioContext, output: AudioNode = ctx.destination) {
    this.ctx = ctx;
    this.output = output;
  }

  /**
   * Fetch and decode a sample ahead of its first `play`, so that play is not late. Resolves to the buffer,
   * or `null` when the file could not be loaded (warned once; later plays of it stay silent).
   */
  preload(url: string): Promise<AudioBuffer | null> {
    let promise = this.loading.get(url);
    if (!promise) {
      promise = fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((data) => (data ? this.ctx.decodeAudioData(data) : null))
        .catch(() => null)
        .then((buffer) => {
          this.buffers.set(url, buffer);
          if (!buffer) console.warn(`[audio] could not load sample ${url}`);
          return buffer;
        });
      this.loading.set(url, promise);
    }
    return promise;
  }

  /** Whether the sample is decoded and ready to play. */
  has(url: string): boolean {
    return !!this.buffers.get(url);
  }

  /**
   * Play the sample once, now. Returns whether it sounded: not while the context isn't running (a sound
   * started then would play late, on resume), and not on the first call for a URL that was not preloaded
   * (that call starts its decode; it does not play late either).
   */
  play(url: string, options: SamplePlayOptions = {}): boolean {
    if (this.ctx.state !== 'running') return false;
    const buffer = this.buffers.get(url);
    if (buffer === undefined) void this.preload(url);
    if (!buffer) return false;
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = options.rate ?? 1;
    gain.gain.value = options.volume ?? 1;
    src.connect(gain).connect(this.output);
    src.start();
    return true;
  }
}
