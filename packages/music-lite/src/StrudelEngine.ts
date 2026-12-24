import {
  audibleNow,
  audioEventFromValue,
  DEFAULT_SOUND,
  FeatureTracker,
  keepAudioRunning,
  playNote,
  resumeIfNeeded,
  type AudioFeatures,
  type AudioRtpcName,
  type AudioScheduledEvent,
  type AudioSongConfig,
  type IAudioEngine,
  type ScheduledNote,
  withOctave,
  withSongFallbacks,
} from '@cymal/audio';
import { beatsPerCycle, bpmOfCps, cpsOfBpm, declaredTempo, DEFAULT_BEATS_PER_CYCLE, DEFAULT_BPM } from '@cymal/audio';
import {
  bootSuperdough,
  createStrudelScheduler,
  requireObjectParams,
  prewarmPatternSamples,
  type StrudelScheduler,
  type StrudelEngineOptions,
} from './strudel';
import {
  getAudioContext,
  getSuperdoughAudioController,
  samples,
  superdough,
} from '@strudel/webaudio';

/**
 * Pure Strudel WebAudio (`@strudel/webaudio` + Superdough) engine implementing `IAudioEngine`.
 * Supports native per-event `.lpf()`, `.hpf()`, `.room()`, `.distort()`, `.delay()`, `.slow()`,
 * continuous signals (`sine.range(...)`), built-in Superdough synths, external sample packs,
 * AND taps Superdough's master output into an AnalyserNode for real-time Pixi visualizations.
 */
export class StrudelEngine implements IAudioEngine {
  private readonly sampleMaps: readonly string[];
  private readonly context: AudioContext | undefined;
  private analyser: AnalyserNode | null = null;
  private stopKeepRunning: (() => void) | null = null;
  private tappedDest: GainNode | null = null;
  private readonly scheduler: StrudelScheduler;
  private config: AudioSongConfig | null = null;
  private currentCode = '';
  private readonly tracker = new FeatureTracker(DEFAULT_BPM);
  /** Beats in one cycle of the loaded code: what turns `rtpc.bpm` into the scheduler's cycle speed. */
  private beats = DEFAULT_BEATS_PER_CYCLE;
  private playing = false;
  private loadSeq = 0;
  private loadInFlight = false;
  private resumeAfterLoad = false;
  private playSeq = 0;
  private playInFlight = false;
  private startedAt = 0;
  private pendingCycle: number | null = null;

  constructor(options: StrudelEngineOptions = {}) {
    this.sampleMaps = options.sampleMaps ?? [];
    this.context = options.context;
    this.scheduler = createStrudelScheduler({
      getTime: () => getAudioContext().currentTime,
      latency: 0.15,
      onNote: (note) => this.handleTrigger(note),
    });
  }

  private rtpc: Record<AudioRtpcName, number> = {
    masterGain: 0.8,
    lpfHz: 18000,
    hpfHz: 20,
    distort: 0,
    reverbWet: 0,
    delayWet: 0,
    tapeWow: 0,
    bpm: DEFAULT_BPM,
    visualOffsetMs: 0,
  };

  private async ensureSuperdough(shouldResume = true): Promise<AudioContext> {
    const ctx = await bootSuperdough({
      sampleMaps: this.sampleMaps,
      sampleWaitMs: 2500,
      context: this.context,
    });
    if (shouldResume) {
      await resumeIfNeeded(ctx);
    }
    this.stopKeepRunning ??= keepAudioRunning(ctx);
    const ctrl = getSuperdoughAudioController();
    const dest = ctrl?.output?.destinationGain ?? null;
    if (dest && dest !== this.tappedDest) {
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;
      dest.connect(this.analyser);
      dest.gain.setTargetAtTime(this.rtpc.masterGain, ctx.currentTime, 0.03);
      this.tappedDest = dest;
    }
    return ctx;
  }

  async load(config: AudioSongConfig): Promise<boolean> {
    const seq = ++this.loadSeq;
    const resume = this.playing || this.playInFlight || this.resumeAfterLoad;
    if (this.playing || this.playInFlight) this.stop();
    this.resumeAfterLoad = resume;
    this.loadInFlight = true;
    this.tracker.resetOrbits();
    this.config = config;
    this.currentCode = config.code;

    // the tempo is the code's: what it declares, known for certain once play() has evaluated it
    this.setBeats(beatsPerCycle(config.code));
    this.setRtpc('bpm', declaredTempo(config.code)?.bpm ?? DEFAULT_BPM);
    this.setRtpc('masterGain', config.masterGain ?? 0.8);
    this.setRtpc('lpfHz', config.lpfHz ?? 18000);
    this.setRtpc('hpfHz', config.hpfHz ?? 20);
    this.setRtpc('distort', config.distort ?? 0);
    this.setRtpc('reverbWet', config.reverbWet ?? 0);
    this.setRtpc('delayWet', config.delayWet ?? 0);
    this.setRtpc('tapeWow', config.tapeWow ?? 0);
    try {
      if (config.samplesUrl) {
        await this.reloadSamples(seq);
      }
    } catch (err) {
      if (seq !== this.loadSeq) return false;
      this.loadInFlight = false;
      this.resumeAfterLoad = false;
      throw err;
    }
    if (seq !== this.loadSeq) return false;
    this.loadInFlight = false;
    if (this.resumeAfterLoad) {
      this.resumeAfterLoad = false;
      await this.play();
    }
    return seq === this.loadSeq;
  }

  async reloadSamples(seq?: number): Promise<void> {
    const samplesUrl = this.config?.samplesUrl;
    if (!samplesUrl) return;
    // Do not await ctx.resume() during background load(): Chrome leaves resume() pending before a user gesture
    await this.ensureSuperdough(false);
    if (seq !== undefined && seq !== this.loadSeq) return;
    try {
      const bustUrl = samplesUrl.startsWith('/')
        ? `${samplesUrl}${samplesUrl.includes('?') ? '&' : '?'}t=${Date.now()}`
        : samplesUrl;
      await samples(bustUrl);
    } catch {
      // Optional external samples shouldn't block playback
    }
  }

  async play(): Promise<void> {
    if (this.loadInFlight) {
      this.resumeAfterLoad = true;
      try {
        const ctx = getAudioContext();
        if (ctx) void resumeIfNeeded(ctx);
      } catch {
        // AudioContext not created yet; load completion will resume on play()
      }
      return;
    }
    if (!this.config) return;
    const playSeq = ++this.playSeq;
    const loadSeq = this.loadSeq;
    const isStale = () => playSeq !== this.playSeq || loadSeq !== this.loadSeq || this.loadInFlight;
    this.playInFlight = true;
    try {
      const ctx = await this.ensureSuperdough();
      if (isStale()) return;

      const evaluated = await this.scheduler.setCode(this.currentCode);
      this.readTempo(this.currentCode, evaluated.cps);
      if (!evaluated.cps) this.scheduler.setCps(cpsOfBpm(this.rtpc.bpm, this.beats));
      await prewarmPatternSamples(this.scheduler.pattern!);
      if (isStale()) return;
      this.startedAt = ctx.currentTime;
      await this.scheduler.start();
      if (isStale()) {
        this.scheduler.pause();
        return;
      }
      if (this.pendingCycle !== null) {
        this.scheduler.seek(this.pendingCycle);
        this.pendingCycle = null;
      }
      this.playing = true;
    } finally {
      if (playSeq === this.playSeq) this.playInFlight = false;
    }
  }

  async updateCode(code: string): Promise<void> {
    const evaluated = await this.scheduler.setCode(code);
    this.currentCode = code;
    if (this.config) this.config = { ...this.config, code };
    this.readTempo(code, evaluated.cps);
  }

  getCode(): string {
    return this.currentCode;
  }

  pause(): void {
    this.playSeq++;
    this.playInFlight = false;
    this.resumeAfterLoad = false;
    this.scheduler.pause();
    this.playing = false;
  }

  stop(): void {
    this.playSeq++;
    this.playInFlight = false;
    this.resumeAfterLoad = false;
    this.scheduler.stop();
    this.tracker.clear(true);
    this.pendingCycle = null;
    this.playing = false;
  }

  seekCycle(cycle: number): void {
    const target = Math.max(0, cycle);
    this.tracker.clear(false);
    this.tracker.features.cycle = target;
    this.tracker.features.beatPhase = this.tracker.beatPhaseAt(target);
    // While playing it takes effect at once; otherwise the next play() applies it
    this.pendingCycle = this.playing ? null : target;
    this.scheduler.seek(target);
  }

  isPlaying(): boolean {
    return this.playing;
  }

  private setBeats(beats: number): void {
    this.beats = beats;
    this.tracker.setBeatsPerCycle(beats);
  }

  /**
   * After evaluating `code`: take its beats per cycle, and report the BPM of the cycle speed it set (`cps`),
   * or of the speed playing now when it set none.
   */
  private readTempo(code: string, cps: number | undefined): void {
    const playing = cpsOfBpm(this.rtpc.bpm, this.beats);
    this.setBeats(beatsPerCycle(code));
    this.rtpc.bpm = Math.round(bpmOfCps(cps || playing, this.beats));
  }

  setRtpc(name: AudioRtpcName, value: number): void {
    this.rtpc[name] = value;
    if (name === 'masterGain' && this.tappedDest) {
      const ctx = getAudioContext();
      this.tappedDest.gain.setTargetAtTime(value, ctx.currentTime, 0.03);
    } else if (name === 'bpm') {
      this.scheduler.setCps(cpsOfBpm(value, this.beats));
    }
  }

  getRtpc(name: AudioRtpcName): number {
    return this.rtpc[name];
  }

  getFeatures(dt = 1 / 60): AudioFeatures {
    const now = this.playing ? audibleNow(getAudioContext(), this.rtpc.visualOffsetMs) : 0;
    const cycle = this.playing ? this.scheduler.cycleAt(now) : undefined;
    return this.tracker.sample(dt, now, this.startedAt, this.rtpc.bpm, this.playing, this.analyser, cycle);
  }

  queryUpcoming(lookaheadSec: number): AudioScheduledEvent[] {
    const now = this.playing ? audibleNow(getAudioContext(), this.rtpc.visualOffsetMs) : 0;
    if (!this.playing || lookaheadSec <= 0) return [];
    const notes = this.scheduler.query(now, now + lookaheadSec);
    if (!notes) {
      // The scheduler can't tell yet: fall back to what the tracker has seen scheduled
      const nowSong = Math.max(0, now - this.startedAt);
      return this.tracker.features.upcomingEvents.filter((ev) => ev.time >= nowSong && ev.time <= nowSong + lookaheadSec);
    }
    return notes.map((note) => this.toAudioEvent(note));
  }

  private toAudioEvent(note: ScheduledNote): AudioScheduledEvent {
    return audioEventFromValue(note.params, note.time - this.startedAt, note.duration, note.cycle, DEFAULT_SOUND);
  }

  private handleTrigger(note: ScheduledNote): void {
    const { time: targetTime, duration } = note;
    requireObjectParams(note.params);
    // The song's values fill in what the note leaves unset (@cymal/audio)
    const val = withOctave(withSongFallbacks(note.params, this.rtpc));
    const ev = this.toAudioEvent({ ...note, params: val });
    this.tracker.enqueue(ev);

    playNote(() => superdough(val, targetTime, duration, this.scheduler.cps, note.cycle));
  }

  destroy(): void {
    this.stop();
    this.stopKeepRunning?.();
    this.stopKeepRunning = null;
    if (this.tappedDest && this.analyser) {
      try {
        this.tappedDest.disconnect(this.analyser);
      } catch {
        // already disconnected
      }
    }
    this.tappedDest = null;
    this.analyser = null;
  }
}
