/// <reference path="./strudel.d.ts" />
import type { StrudelPattern } from '@strudel/core';
import {
  getAudioContext,
  getSuperdoughAudioController,
  initAudio,
  maxPolyphony,
  multiChannelOrbits,
  setAudioContext,
  setMaxPolyphony,
  setMultiChannelOrbits,
  setSuperdoughAudioController,
  superdough,
  type SuperdoughController,
} from '@strudel/webaudio';
import { encodeChannelsToWav, type OfflineHap } from '@cymal/audio';
import { evaluatePatternMemo } from './PatternParser';
import { bootSuperdough, DEFAULT_STRUDEL_SAMPLE_MAPS } from './superdoughRuntime';

/** Longest loop `detectLoopBars` looks for; a song that does not repeat within it exports this many bars. */
export const MAX_LOOP_BARS = 32;

const num = (x: { valueOf(): number } | number | undefined) => (typeof x === 'object' ? x.valueOf() : Number(x ?? 0));

/**
 * Detect total bars in an `arrange([bars, pattern], ...)` call when present in Strudel source code.
 */
export function detectArrangedBarCount(code: string): number | null {
  const active = code.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const match = /\barrange\s*\(/.exec(active);
  if (!match) return null;

  const openIdx = match.index + match[0].length - 1;
  let depth = 0;
  let closeIdx = -1;
  for (let i = openIdx; i < active.length; i++) {
    const ch = active[i];
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) {
        closeIdx = i;
        break;
      }
    }
  }
  if (closeIdx < 0) return null;

  const body = active.slice(openIdx + 1, closeIdx);
  let total = 0;
  const entryRe = /\[\s*([0-9]+(?:\.[0-9]+)?)\s*,/g;
  let m: RegExpExecArray | null;
  while ((m = entryRe.exec(body)) !== null) {
    const bars = Number(m[1]);
    if (Number.isFinite(bars) && bars > 0) total += bars;
  }
  return total > 0 ? Math.ceil(total) : null;
}

/**
 * Smallest bar count after which the whole pattern repeats (1, 2, 4, 8, 16 or 32), so a loop-based song
 * without `arrange()` exports one full loop instead of an arbitrary couple of bars.
 */
export function detectLoopBars(pattern: StrudelPattern, cps: number, maxBars = MAX_LOOP_BARS): number {
  const probe = maxBars * 2;
  const sig: string[] = Array.from({ length: probe }, () => '');
  const rows: string[][] = Array.from({ length: probe }, () => []);
  for (const hap of pattern.queryArc?.(0, probe, { _cps: cps }) ?? []) {
    if (!hap.whole || !hap.hasOnset()) continue;
    const begin = num(hap.whole.begin);
    const bar = Math.floor(begin + 1e-9);
    if (bar < 0 || bar >= probe) continue;
    const v = (hap.value ?? {}) as Record<string, unknown>;
    rows[bar]!.push(`${Math.round((begin - bar) * 1920)}:${Math.round((num(hap.whole.end) - begin) * 1920)}:${v.s ?? ''}:${v.note ?? v.n ?? ''}:${v.bank ?? ''}`);
  }
  for (let b = 0; b < probe; b++) sig[b] = rows[b]!.sort().join('|');
  for (let period = 1; period <= maxBars; period *= 2) {
    let same = true;
    for (let b = 0; b + period < probe && same; b++) same = sig[b] === sig[b + period];
    if (same) return period;
  }
  return maxBars;
}

/** Keep only fields `postMessage` can copy (numbers, strings, booleans, plain arrays of them). */
export function clonableHapValue(val: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val)) {
    const t = typeof v;
    if (v === null || t === 'string' || t === 'number' || t === 'boolean') out[k] = v;
    else if (Array.isArray(v) && v.every((x) => x === null || ['string', 'number', 'boolean'].includes(typeof x))) out[k] = v;
  }
  return out;
}

/** Query every onset hap of a Strudel pattern into structured-clonable `OfflineHap[]`. */
export function queryOfflineHaps(
  code: string,
  fallbackBpm: number,
  bars?: number,
): { cps: number; bars: number; haps: OfflineHap[] } {
  const { pattern, cps: declared } = evaluatePatternMemo(code);
  const cps = declared && declared > 0 ? declared : fallbackBpm / 240;
  const detectedBars = detectArrangedBarCount(code) ?? detectLoopBars(pattern, cps);
  const total = Math.max(1, Math.round(bars ?? detectedBars));
  const haps: OfflineHap[] = [];
  for (const hap of pattern.queryArc?.(0, total, { _cps: cps }) ?? []) {
    if (!hap.whole || !hap.hasOnset()) continue;
    hap.ensureObjectValue?.();
    const cycleBegin = num(hap.whole.begin);
    if (cycleBegin < 0 || cycleBegin >= total) continue;
    const val = (hap.value ?? {}) as Record<string, unknown>;
    haps.push({ cycleBegin, durSec: hap.duration / cps, val: clonableHapValue(val) });
  }
  haps.sort((a, b) => a.cycleBegin - b.cycleBegin);
  return { cps, bars: total, haps };
}

export interface OfflineMixRtpc {
  masterGain?: number;
  lpfHz?: number;
  hpfHz?: number;
  distort?: number;
  reverbWet?: number;
  delayWet?: number;
}

export interface BackingInfo {
  cps: number;
  bars: number;
  sampleRate: number;
  /** Song length plus the ringout tail, in frames. */
  totalFrames: number;
  chunkCount: number;
}

export interface BackingPcm extends BackingInfo {
  left: Float32Array;
  right: Float32Array;
}

/** One chunk's audio, tail included: add it into the song at frame `offset`. */
export interface RenderedChunk {
  index: number;
  offset: number;
  left: Float32Array;
  right: Float32Array;
}

export interface BackingRenderer extends BackingInfo {
  /** Render one chunk (`null` when it has no notes). Chunks are independent: any order, any process. */
  renderChunk(index: number): Promise<RenderedChunk | null>;
}

export interface RenderHapsOptions {
  rtpc?: OfflineMixRtpc;
  /** Extra ringout tail in seconds for reverb/delay decay (default 2.5). */
  tailSeconds?: number;
  /** Output sample rate in Hz (default 44100). */
  sampleRate?: number;
  /** Bars per OfflineAudioContext chunk (default 8). */
  chunkBars?: number;
  /**
   * Voice limit while scheduling. Offline, every note of a chunk is scheduled before any has ended, so
   * Superdough's live limit (128) would cut a note 0.25 s after the note 128 places later, which live playback
   * never does. Default 4096; the live value is restored afterwards.
   */
  maxPolyphony?: number;
  /**
   * Sample maps to load, as live playback's `sampleMaps` (pass the same list, so an export sounds like playback).
   * Default `DEFAULT_STRUDEL_SAMPLE_MAPS`; `[]` renders with the built-in and fallback voices only.
   */
  sampleMaps?: readonly string[];
  /**
   * The app's shared `AudioContext`, as its live engine gets it. Superdough boots once per page; when an export
   * is the first thing to need audio, this is the context it boots on, so a later engine with the same context
   * still starts. Without it, an export before the first playback boots Superdough on a context of its own,
   * and an engine created afterwards with the shared context throws. Each chunk still renders on its own
   * `OfflineAudioContext`; this one is only booted, never rendered to.
   */
  context?: AudioContext;
  /** Optional progress callback for UI status updates. */
  onProgress?: (label: string) => void;
  /** Called once the song length is known, before any rendering. */
  onSongInfo?: (info: BackingInfo) => void;
}

export interface RenderPatternOptions extends RenderHapsOptions {
  code: string;
  /** Tempo to use when the code does not declare one with `setcps`. */
  bpm: number;
  /** Bars to render; by default the `arrange()` total, or one full loop of the pattern (see `detectLoopBars`). */
  bars?: number;
}

let contextGuardsInstalled = false;
const controllerByContext = new WeakMap<BaseAudioContext, SuperdoughController>();
const ORIGINAL_ONENDED = Symbol('originalOnended');

/**
 * Superdough 1.3 assumes one AudioContext per page. An export runs one OfflineAudioContext per chunk next to
 * the live one, and two pieces of global state then break:
 *
 * 1. Filters, compressors and supersaw/wavetable oscillators are reused from one module-wide pool keyed by node
 *    type only. A note can be handed a node of another context; connecting it throws and the note is dropped.
 * 2. A note's clean-up runs from `onended` and builds helper nodes from the *current* global context; an event
 *    dispatched after its chunk finished rendering finds the next chunk (or the live context) there, and throws.
 *
 * Installed on first export and kept: the pool still holds offline nodes after an export, and live playback
 * must skip them too. For live-only use both guards are no-ops (every node belongs to the current context).
 */
export function guardSuperdoughContexts(): void {
  if (contextGuardsInstalled || typeof WeakRef === 'undefined' || typeof AudioNode === 'undefined') return;
  contextGuardsInstalled = true;

  const deref = WeakRef.prototype.deref;
  WeakRef.prototype.deref = function guardedDeref(this: WeakRef<WeakKey>) {
    const target = deref.call(this);
    return target instanceof AudioNode && target.context !== getAudioContext() ? undefined : target;
  };

  const desc = Object.getOwnPropertyDescriptor(AudioScheduledSourceNode.prototype, 'onended');
  if (!desc?.get || !desc.set) return;
  const { get, set } = desc;
  Object.defineProperty(AudioScheduledSourceNode.prototype, 'onended', {
    configurable: true,
    enumerable: desc.enumerable,
    get(this: AudioScheduledSourceNode & { [ORIGINAL_ONENDED]?: unknown }) {
      return ORIGINAL_ONENDED in this ? this[ORIGINAL_ONENDED] : get.call(this);
    },
    set(this: AudioScheduledSourceNode & { [ORIGINAL_ONENDED]?: unknown }, handler: unknown) {
      this[ORIGINAL_ONENDED] = handler;
      if (typeof handler !== 'function') {
        set.call(this, handler);
        return;
      }
      const node = this;
      set.call(this, function runInOwnContext(this: AudioScheduledSourceNode, ev: Event) {
        const own = controllerByContext.get(node.context);
        const current = getAudioContext();
        if (!own || node.context === current) return (handler as (e: Event) => unknown).call(this, ev);
        const currentController = getSuperdoughAudioController();
        setAudioContext(node.context);
        setSuperdoughAudioController(own);
        try {
          return (handler as (e: Event) => unknown).call(this, ev);
        } finally {
          setAudioContext(current);
          setSuperdoughAudioController(currentController);
        }
      });
    },
  });
}

export function addInto(out: Float32Array, src: Float32Array, offset: number): void {
  const n = Math.min(src.length, out.length - offset);
  for (let i = 0; i < n; i++) out[offset + i]! += src[i]!;
}

/** Add a rendered chunk into whole-song channels. */
export function addChunkInto(left: Float32Array, right: Float32Array, chunk: RenderedChunk): void {
  addInto(left, chunk.left, chunk.offset);
  addInto(right, chunk.right, chunk.offset);
}

/**
 * Boot Superdough for offline rendering and return a chunked renderer over pre-queried `OfflineHap[]`.
 * Chunk tails overlap-add into following chunks, so chunks can be rendered in any order or process and summed.
 */
export async function prepareHapsRender(
  queried: { cps: number; bars: number; haps: OfflineHap[] },
  opts: RenderHapsOptions = {},
): Promise<BackingRenderer> {
  const { cps, bars, haps } = queried;
  const tailSeconds = opts.tailSeconds ?? 2.5;
  const sampleRate = opts.sampleRate ?? 44100;
  const chunkBars = Math.max(1, Math.round(opts.chunkBars ?? 8));
  const totalFrames = Math.ceil((bars / cps + tailSeconds) * sampleRate);

  const rtpc = opts.rtpc ?? {};
  const masterGain = rtpc.masterGain ?? 0.85;
  const lpfHz = rtpc.lpfHz ?? 18000;
  const hpfHz = rtpc.hpfHz ?? 20;
  const distort = rtpc.distort ?? 0;
  const reverbWet = rtpc.reverbWet ?? 0;
  const delayWet = rtpc.delayWet ?? 0;

  const chunks: OfflineHap[][] = [];
  for (let start = 0, i = 0; start < bars; start += chunkBars) {
    const end = Math.min(bars, start + chunkBars);
    const list: OfflineHap[] = [];
    while (i < haps.length && haps[i]!.cycleBegin < end) list.push(haps[i++]!);
    chunks.push(list);
  }
  const info: BackingInfo = { cps, bars, sampleRate, totalFrames, chunkCount: chunks.length };
  opts.onSongInfo?.(info);

  opts.onProgress?.('Loading sounds and sample maps...');
  guardSuperdoughContexts();
  await bootSuperdough({
    sampleMaps: opts.sampleMaps ?? DEFAULT_STRUDEL_SAMPLE_MAPS,
    sampleWaitMs: Infinity,
    context: opts.context,
  });

  const renderChunk = async (c: number): Promise<RenderedChunk | null> => {
    const chunkHaps = chunks[c];
    if (!chunkHaps || chunkHaps.length === 0) return null;
    const liveCtx = getAudioContext();
    const liveController = getSuperdoughAudioController();
    if (!liveController) throw new Error('SuperdoughAudioController is unavailable for offline rendering');
    const ControllerCtor = liveController.constructor as new (ctx: BaseAudioContext) => SuperdoughController;
    const liveMultiChannelOrbits = multiChannelOrbits;
    const liveMaxPolyphony = maxPolyphony;

    const startBar = c * chunkBars;
    const endBar = Math.min(bars, startBar + chunkBars);
    const chunkCtx = new OfflineAudioContext(2, Math.ceil(((endBar - startBar) / cps + tailSeconds) * sampleRate), sampleRate);
    try {
      setAudioContext(chunkCtx);
      const controller = new ControllerCtor(chunkCtx);
      controllerByContext.set(chunkCtx, controller);
      setSuperdoughAudioController(controller);
      await initAudio({ maxPolyphony: opts.maxPolyphony ?? 4096, multiChannelOrbits: false });
      controller.output?.destinationGain?.gain.setValueAtTime(masterGain, 0);

      for (const item of chunkHaps) {
        const val = { ...item.val };
        if (val.lpf === undefined && val.cutoff === undefined && lpfHz < 16000) val.lpf = lpfHz;
        if (val.hpf === undefined && hpfHz > 30) val.hpf = hpfHz;
        if (val.distort === undefined && distort > 0.005) val.distort = distort;
        if (val.room === undefined && reverbWet > 0.01) val.room = reverbWet;
        if (val.delay === undefined && delayWet > 0.01) val.delay = delayWet;
        try {
          await superdough(val, (item.cycleBegin - startBar) / cps, item.durSec, cps, item.cycleBegin);
        } catch {
          // Ignore individual unresolvable sample hits during offline export
        }
      }
    } finally {
      setAudioContext(liveCtx);
      setSuperdoughAudioController(liveController);
      setMultiChannelOrbits(liveMultiChannelOrbits);
      setMaxPolyphony(liveMaxPolyphony);
    }

    const buf = await chunkCtx.startRendering();
    const left = buf.getChannelData(0);
    return {
      index: c,
      offset: Math.round((startBar / cps) * sampleRate),
      left,
      right: buf.numberOfChannels > 1 ? buf.getChannelData(1) : left,
    };
  };

  return { ...info, renderChunk };
}

/** Render a Strudel pattern offline to stereo Float32Array PCM channels. */
export async function renderPatternToPcm(opts: RenderPatternOptions): Promise<BackingPcm> {
  opts.onProgress?.('Reading the song...');
  const queried = queryOfflineHaps(opts.code, opts.bpm, opts.bars);
  const renderer = await prepareHapsRender(queried, opts);
  const left = new Float32Array(renderer.totalFrames);
  const right = new Float32Array(renderer.totalFrames);
  const chunkBars = Math.max(1, Math.round(opts.chunkBars ?? 8));
  for (let c = 0; c < renderer.chunkCount; c++) {
    const startBar = c * chunkBars;
    opts.onProgress?.(
      `Rendering audio: bar ${startBar + 1}–${Math.min(renderer.bars, startBar + chunkBars)}/${renderer.bars} (${Math.round((startBar / renderer.bars) * 100)}%)...`,
    );
    const chunk = await renderer.renderChunk(c);
    if (chunk) addChunkInto(left, right, chunk);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  const { renderChunk: _, ...info } = renderer;
  return { ...info, left, right };
}

/** Render a Strudel pattern offline and encode it as a 16-bit stereo PCM WAV `Blob`. */
export async function renderPatternToWav(opts: RenderPatternOptions): Promise<Blob> {
  const pcm = await renderPatternToPcm(opts);
  opts.onProgress?.('Encoding 16-bit stereo WAV...');
  return new Blob([encodeChannelsToWav([pcm.left, pcm.right], pcm.sampleRate)], { type: 'audio/wav' });
}
