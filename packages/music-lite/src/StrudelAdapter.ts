import {
  audibleNow,
  FeatureTracker,
  keepAudioRunning,
  playNote,
  resumeIfNeeded,
  type AudioFeatures,
  type AudioRtpcName,
  type AudioScheduledEvent,
  type AudioSongConfig,
  type IAudioEngine,
} from '@cymal/audio';
import {
  bootSuperdough,
  computeCyclistCycle,
  evaluatePatternMemo,
  extractAudioEvent,
  prewarmPatternSamples,
  queryCyclistUpcoming,
  seekCyclistToCycle,
  type StrudelAdapterOptions,
} from '@cymal/strudel';
import { Cyclist, type StrudelHap } from '@strudel/core';
import {
  getAudioContext,
  getSuperdoughAudioController,
  samples,
  webaudioOutput,
} from '@strudel/webaudio';

/**
 * Pure Strudel WebAudio (`@strudel/webaudio` + Superdough) engine implementing `IAudioEngine`.
 * Supports native per-event `.lpf()`, `.hpf()`, `.room()`, `.distort()`, `.delay()`, `.slow()`,
 * continuous signals (`sine.range(...)`), built-in Superdough synths, external sample packs,
 * AND taps Superdough's master output into an AnalyserNode for real-time Pixi visualizations.
 */
export class StrudelAdapter implements IAudioEngine {
  private readonly loadDefaultSamples: boolean;
  private readonly context: AudioContext | undefined;
  private analyser: AnalyserNode | null = null;
  private stopKeepRunning: (() => void) | null = null;
  private tappedDest: GainNode | null = null;
  private cyclist: Cyclist | null = null;
  private cyclistLatency = 0.1;
  private config: AudioSongConfig | null = null;
  private currentCode = '';
  private readonly tracker = new FeatureTracker(82);
  private playing = false;
  private loadSeq = 0;
  private loadInFlight = false;
  private resumeAfterLoad = false;
  private playSeq = 0;
  private playInFlight = false;
  private startedAt = 0;
  private pendingCycle: number | null = null;

  constructor(options: StrudelAdapterOptions = {}) {
    this.loadDefaultSamples = Boolean(options.loadDefaultSamples);
    this.context = options.context;
  }

  private rtpc: Record<AudioRtpcName, number> = {
    masterGain: 0.8,
    lpfHz: 18000,
    hpfHz: 20,
    distort: 0,
    reverbWet: 0,
    delayWet: 0,
    tapeWow: 0,
    bpm: 82,
    visualOffsetMs: 0,
  };

  private async ensureSuperdough(shouldResume = true): Promise<AudioContext> {
    const ctx = await bootSuperdough({
      loadDefaultSamples: this.loadDefaultSamples,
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

    this.setRtpc('bpm', config.bpm);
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

      const evaluated = evaluatePatternMemo(this.currentCode);

      if (evaluated.cps) {
        this.rtpc.bpm = Math.round(evaluated.cps * 60 * 4);
      }

      const desiredLatency = 0.15;
      if (!this.cyclist || this.cyclistLatency !== desiredLatency) {
        this.cyclist?.stop();
        this.cyclistLatency = desiredLatency;
        this.cyclist = new Cyclist({
          getTime: () => getAudioContext().currentTime,
          interval: 0.08,
          latency: desiredLatency,
          onTrigger: (hap, deadline, duration, cps, targetTime) => {
            this.handleTrigger(hap, deadline, duration, cps, targetTime);
          },
        });
      }

      const cps = evaluated.cps ?? this.rtpc.bpm / 60 / 4;
      await prewarmPatternSamples(evaluated.pattern);
      if (isStale()) return;
      this.cyclist.setCps(cps);
      await this.cyclist.setPattern(evaluated.pattern, false);
      if (isStale()) return;
      this.startedAt = ctx.currentTime;
      await this.cyclist.start();
      if (isStale()) {
        this.cyclist.pause();
        return;
      }
      if (this.pendingCycle !== null) {
        seekCyclistToCycle(this.cyclist, this.pendingCycle, ctx.currentTime);
        this.pendingCycle = null;
      }
      this.playing = true;
    } finally {
      if (playSeq === this.playSeq) this.playInFlight = false;
    }
  }

  async updateCode(code: string): Promise<void> {
    const evaluated = evaluatePatternMemo(code);
    this.currentCode = code;
    if (this.config) this.config = { ...this.config, code };
    if (evaluated.cps) {
      this.rtpc.bpm = Math.round(evaluated.cps * 60 * 4);
      this.cyclist?.setCps(evaluated.cps);
    }
    if (this.cyclist) {
      await this.cyclist.setPattern(evaluated.pattern, false);
    }
  }

  getCode(): string {
    return this.currentCode;
  }

  pause(): void {
    this.playSeq++;
    this.playInFlight = false;
    this.resumeAfterLoad = false;
    this.cyclist?.pause();
    this.playing = false;
  }

  stop(): void {
    this.playSeq++;
    this.playInFlight = false;
    this.resumeAfterLoad = false;
    this.cyclist?.stop();
    this.tracker.clear(true);
    this.pendingCycle = null;
    this.playing = false;
  }

  seekCycle(cycle: number): void {
    const target = Math.max(0, cycle);
    this.tracker.clear(false);
    this.tracker.features.cycle = target;
    this.tracker.features.beatPhase = ((target * 4) % 1 + 1) % 1;
    if (this.cyclist && this.playing) {
      seekCyclistToCycle(this.cyclist, target, getAudioContext().currentTime);
      this.pendingCycle = null;
    } else {
      this.pendingCycle = target;
      if (this.cyclist) {
        this.cyclist.lastBegin = target;
        this.cyclist.lastEnd = target;
        this.cyclist.num_cycles_at_cps_change = target;
        this.cyclist.num_ticks_since_cps_change = 0;
      }
    }
  }

  isPlaying(): boolean {
    return this.playing;
  }

  setRtpc(name: AudioRtpcName, value: number): void {
    this.rtpc[name] = value;
    if (name === 'masterGain' && this.tappedDest) {
      const ctx = getAudioContext();
      this.tappedDest.gain.setTargetAtTime(value, ctx.currentTime, 0.03);
    } else if (name === 'bpm') {
      this.cyclist?.setCps(value / 60 / 4);
    }
  }

  getRtpc(name: AudioRtpcName): number {
    return this.rtpc[name];
  }

  getFeatures(dt = 1 / 60): AudioFeatures {
    const now = this.playing ? audibleNow(getAudioContext(), this.rtpc.visualOffsetMs) : 0;
    const cycle = computeCyclistCycle(this.cyclist, now, this.playing);
    return this.tracker.sample(dt, now, this.startedAt, this.rtpc.bpm, this.playing, this.analyser, cycle);
  }

  queryUpcoming(lookaheadSec: number): AudioScheduledEvent[] {
    const now = this.playing ? audibleNow(getAudioContext(), this.rtpc.visualOffsetMs) : 0;
    return queryCyclistUpcoming(
      this.cyclist,
      this.startedAt,
      now,
      lookaheadSec,
      this.playing,
      'triangle',
      this.tracker.features.upcomingEvents,
    );
  }

  private handleTrigger(hap: StrudelHap, deadline: number, duration: number, cps: number, targetTime: number): void {
    if (!hap.hasOnset()) return;
    hap.ensureObjectValue?.();
    const val = (hap.value ?? {}) as Record<string, unknown>;

    if (val.lpf === undefined && val.cutoff === undefined && this.rtpc.lpfHz < 16000) val.lpf = this.rtpc.lpfHz;
    if (val.hpf === undefined && this.rtpc.hpfHz > 30) val.hpf = this.rtpc.hpfHz;
    if (val.distort === undefined && this.rtpc.distort > 0.005) val.distort = this.rtpc.distort;
    if (val.room === undefined && this.rtpc.reverbWet > 0.01) val.room = this.rtpc.reverbWet;
    if (val.delay === undefined && this.rtpc.delayWet > 0.01) val.delay = this.rtpc.delayWet;

    const ev = extractAudioEvent(hap, targetTime, this.startedAt, duration, 'triangle');
    this.tracker.enqueue(ev);

    playNote(() => webaudioOutput(hap, deadline, duration, cps, targetTime));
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
    this.cyclist = null;
  }
}
