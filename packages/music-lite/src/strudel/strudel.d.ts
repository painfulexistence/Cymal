declare module '@strudel/core' {
  export interface StrudelHap {
    value?: Record<string, unknown>;
    hasOnset(): boolean;
    duration: number;
    whole?: { begin: { valueOf(): number } | number; end: { valueOf(): number } | number };
    ensureObjectValue?: () => void;
  }

  export interface StrudelPattern {
    s(sound: string | StrudelPattern): StrudelPattern;
    sound?(sound: string | StrudelPattern): StrudelPattern;
    note(n: string | StrudelPattern): StrudelPattern;
    gain(g: number | string | StrudelPattern): StrudelPattern;
    slow(n: number): StrudelPattern;
    fast(n: number): StrudelPattern;
    range?(min: number, max: number): StrudelPattern;
    lpf?(freq: number | string | StrudelPattern): StrudelPattern;
    hpf?(freq: number | string | StrudelPattern): StrudelPattern;
    room?(amount: number | string | StrudelPattern): StrudelPattern;
    distort?(amount: number | string | StrudelPattern): StrudelPattern;
    delay?(amount: number | string | StrudelPattern): StrudelPattern;
    delaytime?(sec: number | string | StrudelPattern): StrudelPattern;
    orbit?(n: number | string | StrudelPattern): StrudelPattern;
    pan?(pos: number | string | StrudelPattern): StrudelPattern;
    bank?(name: string | StrudelPattern): StrudelPattern;
    decay?(sec: number | string | StrudelPattern): StrudelPattern;
    release?(sec: number | string | StrudelPattern): StrudelPattern;
    slice?(n: number | number[], pat: string | StrudelPattern): StrudelPattern;
    voicing?(): StrudelPattern;
    dict?(name: string | StrudelPattern): StrudelPattern;
    dictionary?(name: string | StrudelPattern): StrudelPattern;
    anchor?(note: string | number | StrudelPattern): StrudelPattern;
    mode?(mode: string | StrudelPattern): StrudelPattern;
    offset?(n: number | StrudelPattern): StrudelPattern;
    scale?(spec: string | StrudelPattern): StrudelPattern;
    innerBind?<T = Record<string, unknown>>(fn: (val: T) => StrudelPattern): StrudelPattern;
    outerBind?<T = Record<string, unknown>>(fn: (val: T) => StrudelPattern): StrudelPattern;
    fmap?<T = Record<string, unknown>, R = Record<string, unknown>>(fn: (val: T) => R): StrudelPattern;
    queryArc?: (begin: number, end: number, state?: Record<string, unknown>) => StrudelHap[];
  }

  export function s(pat: string): StrudelPattern;
  export function sound(pat: string): StrudelPattern;
  export function note(pat: string): StrudelPattern;
  export function chord(pat: string): StrudelPattern;
  export function n(pat: string | number): StrudelPattern;
  export function stack(...pats: StrudelPattern[]): StrudelPattern;
  export function cat(...pats: StrudelPattern[]): StrudelPattern;
  export function fastcat(...pats: StrudelPattern[]): StrudelPattern;
  export function slowcat(...pats: StrudelPattern[]): StrudelPattern;
  export function arrange(...sections: Array<[number, StrudelPattern]>): StrudelPattern;
  export function pure<T>(value: T): StrudelPattern;
  export function register(name: string | string[], fn: (...args: any[]) => StrudelPattern, patternify?: boolean): unknown;
  export const silence: StrudelPattern;
  export const sine: StrudelPattern;
  export const cosine: StrudelPattern;
  export const saw: StrudelPattern;
  export const tri: StrudelPattern;
  export const isaw: StrudelPattern;
  export const rand: StrudelPattern;
  export const perlin: StrudelPattern;

  export interface CyclistOptions {
    getTime: () => number;
    interval?: number;
    latency?: number;
    onTrigger?: (
      hap: StrudelHap,
      deadline: number,
      duration: number,
      cps: number,
      targetTime: number,
    ) => void;
    onToggle?: (started: boolean) => void;
    onError?: (err: unknown) => void;
  }

  export class Cyclist {
    cps: number;
    latency: number;
    pattern?: StrudelPattern;
    lastBegin?: number;
    lastEnd?: number;
    num_ticks_since_cps_change?: number;
    num_cycles_at_cps_change: number;
    seconds_at_cps_change?: number;
    constructor(opts: CyclistOptions);
    setCps(cps: number): void;
    setPattern(pat: StrudelPattern, autostart?: boolean): Promise<void>;
    start(): Promise<void>;
    pause(): void;
    stop(): void;
  }
}

declare module '@strudel/mini' {
  export function miniAllStrings(): void;
}

declare module '@strudel/webaudio' {
  import type { StrudelHap } from '@strudel/core';

  export interface SuperdoughController {
    audioContext: AudioContext;
    output: {
      destinationGain: GainNode | null;
      channelMerger: ChannelMergerNode | null;
    };
    reset(): void;
  }

  export function initAudio(options?: { maxPolyphony?: number; multiChannelOrbits?: boolean }): Promise<void>;
  export function getAudioContext(): AudioContext;
  export function setAudioContext(ctx: BaseAudioContext | null): AudioContext | null;
  export function getSuperdoughAudioController(): SuperdoughController | null;
  export function setSuperdoughAudioController(ctrl: SuperdoughController | null): void;
  export function resetGlobalEffects(): void;
  export const multiChannelOrbits: boolean;
  export function setMultiChannelOrbits(enabled: boolean): void;
  export const maxPolyphony: number;
  export function setMaxPolyphony(polyphony: number): void;
  export function superdough(
    value: Record<string, unknown>,
    t: number,
    hapDuration: number,
    cps: number,
    cycleTime?: number,
  ): Promise<unknown> | unknown;
  export function registerSynthSounds(): void;
  export function registerZZFXSounds(): void;
  export function registerSound(
    key: string,
    onTrigger: (
      t: number,
      value: Record<string, unknown>,
      onended: () => void,
    ) => { node: AudioNode; stop: (endTime: number) => void },
    data?: Record<string, unknown>,
  ): void;
  export function samples(sampleMap: string | Record<string, unknown>, baseUrl?: string): Promise<void>;
  export function getSampleBuffer(hapValue: Record<string, unknown>, bank: unknown): Promise<{ buffer: AudioBuffer; playbackRate: number }>;
  export function webaudioOutput(
    hap: StrudelHap,
    deadline: number,
    hapDuration: number,
    cps: number,
    t: number,
  ): Promise<unknown> | unknown;
  export const soundMap: { get(): Record<string, unknown> };
}
