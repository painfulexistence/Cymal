import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { aacChunkMeta } from './aacDescription';
import { frameRange } from './frameRange';

export type Mp4VideoCodec = 'avc' | 'av1' | 'vp9';
export type Mp4AudioCodec = 'aac' | 'opus';

export interface ExportMp4Audio {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
}

export interface ExportMp4Progress {
  /** Frames encoded so far, and the total for this export. */
  frame: number;
  totalFrames: number;
  /** Average wall time per frame so far. */
  msPerFrame: number;
}

export interface ExportMp4Options {
  /** The canvas `renderFrame` draws into; each frame is captured from it as a `VideoFrame`. */
  canvas: HTMLCanvasElement | OffscreenCanvas;
  width: number;
  height: number;
  fps: number;
  /** Length of the whole piece; frames cover `[from, to)` of it. */
  durationSec: number;
  from?: number;
  to?: number;
  /**
   * Draw frame `index` (song time `index / fps`) into `canvas`. Called once per frame, in order,
   * starting at the first frame of the range.
   */
  renderFrame: (index: number, timeSec: number) => void | Promise<void>;
  /** Stereo PCM of the whole piece; the `[from, to)` slice becomes the audio track. */
  audio?: ExportMp4Audio;
  /** Video codecs to try, in order. Default: H.264, then AV1, then VP9. */
  videoCodecs?: Mp4VideoCodec[];
  /** Audio codecs to try, in order. Default: AAC, then Opus (Chrome on Linux has no AAC encoder). */
  audioCodecs?: Mp4AudioCodec[];
  /** Video bits/s. Default: 16 Mbit/s at 1080p30, scaled by pixels per second. */
  bitrate?: number;
  /** Audio bits/s. Default 192 kbit/s. */
  audioBitrate?: number;
  /** Seconds between key frames. Default 2. */
  keyFrameSec?: number;
  /** Called when the loop stops for breath (see `YIELD_EVERY_MS`), and after the last frame. */
  onProgress?: (p: ExportMp4Progress) => void;
  /** Calls the export off: it stops before the next frame and rejects with the signal's reason (an `AbortError`). */
  signal?: AbortSignal;
}

export interface ExportMp4Result {
  blob: Blob;
  frames: number;
  videoCodec: Mp4VideoCodec;
  audioCodec: Mp4AudioCodec | null;
}

/**
 * The longest the frame loop runs before it lets the page have the thread: input is answered and the
 * page redraws in between. By the clock, not the frame count: a frame that takes 300 ms to draw gets a
 * pause after each, a quick one after every few.
 */
export const YIELD_EVERY_MS = 50;

/** Frames the encoder may hold before rendering waits for it. */
const MAX_ENCODE_QUEUE = 6;
const AUDIO_CHUNK_FRAMES = 4096;

// Levels high enough for 4K30 (H.264 5.1, AV1 5.0, VP9 5.0).
const VIDEO_CODEC_STRINGS: Record<Mp4VideoCodec, string> = {
  avc: 'avc1.640033',
  av1: 'av01.0.12M.08',
  vp9: 'vp09.00.50.08',
};
const AUDIO_CODEC_STRINGS: Record<Mp4AudioCodec, string> = {
  aac: 'mp4a.40.2',
  opus: 'opus',
};

function videoConfig(codec: Mp4VideoCodec, width: number, height: number, fps: number, bitrate: number): VideoEncoderConfig {
  return {
    codec: VIDEO_CODEC_STRINGS[codec],
    width,
    height,
    bitrate,
    framerate: fps,
    latencyMode: 'quality',
    ...(codec === 'avc' ? { avc: { format: 'avc' as const } } : {}),
  };
}

/** The first codec in `order` this browser can encode at this size, with its encoder config. */
export async function pickVideoCodec(
  order: Mp4VideoCodec[],
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<{ codec: Mp4VideoCodec; config: VideoEncoderConfig } | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of order) {
    const config = videoConfig(codec, width, height, fps, bitrate);
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported) return { codec, config };
    } catch {
      // unsupported codec string in this browser: try the next one
    }
  }
  return null;
}

export async function pickAudioCodec(
  order: Mp4AudioCodec[],
  sampleRate: number,
  bitrate: number,
): Promise<{ codec: Mp4AudioCodec; config: AudioEncoderConfig } | null> {
  if (typeof AudioEncoder === 'undefined') return null;
  for (const codec of order) {
    const config: AudioEncoderConfig = { codec: AUDIO_CODEC_STRINGS[codec], sampleRate, numberOfChannels: 2, bitrate };
    try {
      if ((await AudioEncoder.isConfigSupported(config)).supported) return { codec, config };
    } catch {
      // try the next one
    }
  }
  return null;
}

/** Yield to the event loop without timer throttling, so a background tab keeps rendering at full speed. */
function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      resolve();
    };
    ch.port2.postMessage(null);
  });
}

/**
 * Draw and encode frames `[first, end)` in order, with encoder backpressure and progress. Exported for
 * its tests.
 */
export async function encodeFrames(
  encoder: VideoEncoder,
  opts: Pick<ExportMp4Options, 'canvas' | 'fps' | 'renderFrame' | 'keyFrameSec' | 'onProgress' | 'signal'>,
  first: number,
  end: number,
  failure: () => unknown,
): Promise<void> {
  const { canvas, fps, renderFrame, onProgress, signal } = opts;
  const totalFrames = end - first;
  const frameUs = 1e6 / fps;
  const keyEvery = Math.max(1, Math.round((opts.keyFrameSec ?? 2) * fps));
  const t0 = performance.now();
  let lastYield = t0;
  for (let i = first; i < end; i++) {
    signal?.throwIfAborted();
    if (failure()) throw failure();
    await renderFrame(i, i / fps);
    const n = i - first;
    const frame = new VideoFrame(canvas, { timestamp: Math.round(n * frameUs), duration: Math.round(frameUs) });
    encoder.encode(frame, { keyFrame: n % keyEvery === 0 });
    frame.close();
    while (encoder.encodeQueueSize > MAX_ENCODE_QUEUE) {
      await new Promise((resolve) => encoder.addEventListener('dequeue', resolve, { once: true }));
    }
    const now = performance.now();
    if (now - lastYield >= YIELD_EVERY_MS || n + 1 === totalFrames) {
      onProgress?.({ frame: n + 1, totalFrames, msPerFrame: (now - t0) / (n + 1) });
      await yieldToEventLoop();
      lastYield = performance.now();
    }
  }
}

function defaultBitrate(width: number, height: number, fps: number): number {
  return Math.round((16e6 * (width * height * fps)) / (1920 * 1080 * 30) / 1e5) * 1e5;
}

/**
 * Render frames offline and mux them, with optional audio, into an `.mp4` entirely in the browser
 * (WebCodecs + `mp4-muxer`; no server, no ffmpeg). Frames are captured straight from the canvas, so
 * the GPU image never round-trips through the CPU, and the output is frame-exact however long a
 * frame takes to draw.
 */
export async function exportMp4(opts: ExportMp4Options): Promise<ExportMp4Result> {
  const { width, height, fps, durationSec } = opts;
  if (width % 2 || height % 2) throw new Error(`width and height must be even, got ${width}x${height}`);
  const { first, end } = frameRange(fps, durationSec, opts.from, opts.to);
  const totalFrames = end - first;
  if (totalFrames <= 0) throw new Error('nothing to export: empty time range');
  opts.signal?.throwIfAborted();

  const bitrate = opts.bitrate ?? defaultBitrate(width, height, fps);
  const video = await pickVideoCodec(opts.videoCodecs ?? ['avc', 'av1', 'vp9'], width, height, fps, bitrate);
  if (!video) throw new Error(`no WebCodecs video encoder for ${width}x${height}@${fps} in this browser`);
  const audioBitrate = opts.audioBitrate ?? 192_000;
  const audio = opts.audio
    ? await pickAudioCodec(opts.audioCodecs ?? ['aac', 'opus'], opts.audio.sampleRate, audioBitrate)
    : null;
  if (opts.audio && !audio) throw new Error('no WebCodecs audio encoder (AAC or Opus) in this browser');

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: video.codec, width, height, frameRate: fps },
    audio: opts.audio && audio ? { codec: audio.codec, numberOfChannels: 2, sampleRate: opts.audio.sampleRate } : undefined,
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let failure: unknown = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      failure ??= err;
    },
  });
  videoEncoder.configure(video.config);
  let audioEncoder: AudioEncoder | null = null;
  if (opts.audio && audio) {
    audioEncoder = new AudioEncoder({
      // WebKit describes its AAC with more than the muxer expects (aacDescription.ts)
      output: (chunk, meta) => muxer.addAudioChunk(chunk, audio.codec === 'aac' ? aacChunkMeta(meta) : meta),
      error: (err) => {
        failure ??= err;
      },
    });
    audioEncoder.configure(audio.config);
  }

  try {
    await encodeFrames(videoEncoder, opts, first, end, () => failure);

    if (opts.audio && audioEncoder) {
      const { left, right, sampleRate } = opts.audio;
      const start = Math.round((first / fps) * sampleRate);
      const stop = Math.min(left.length, right.length, Math.round((end / fps) * sampleRate));
      for (let offset = start; offset < stop; offset += AUDIO_CHUNK_FRAMES) {
        opts.signal?.throwIfAborted();
        if (failure) throw failure;
        const count = Math.min(AUDIO_CHUNK_FRAMES, stop - offset);
        const planar = new Float32Array(count * 2);
        planar.set(left.subarray(offset, offset + count), 0);
        planar.set(right.subarray(offset, offset + count), count);
        const data = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: count,
          numberOfChannels: 2,
          timestamp: Math.round(((offset - start) / sampleRate) * 1e6),
          data: planar,
        });
        audioEncoder.encode(data);
        data.close();
        while (audioEncoder.encodeQueueSize > MAX_ENCODE_QUEUE) {
          await new Promise((resolve) => audioEncoder!.addEventListener('dequeue', resolve, { once: true }));
        }
      }
      await audioEncoder.flush();
    }

    await videoEncoder.flush();
    if (failure) throw failure;
    muxer.finalize();
  } finally {
    if (videoEncoder.state !== 'closed') videoEncoder.close();
    if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
  }

  return {
    blob: new Blob([target.buffer], { type: 'video/mp4' }),
    frames: totalFrames,
    videoCodec: video.codec,
    audioCodec: audio?.codec ?? null,
  };
}

export type EncodeH264StreamOptions = Omit<ExportMp4Options, 'audio' | 'videoCodecs' | 'audioCodecs' | 'audioBitrate'> & {
  /**
   * Receives the encoded stream in order. May return a promise (e.g. an upload); encoding waits
   * for it before the next frame, so a slow consumer applies backpressure.
   */
  onData: (bytes: Uint8Array) => void | Promise<void>;
};

/**
 * Like `exportMp4`, but without muxing: frames are encoded as a raw H.264 Annex B stream handed to
 * `onData`, for a host to mux (`ffmpeg -f h264 -r <fps> -i video.h264 -c:v copy ...`). Use it when
 * the mp4 should not be built in browser memory, or the audio should be encoded elsewhere (AAC on
 * Linux, where Chrome has no AAC encoder). Video only; raw H.264 has no timestamps, so the host
 * stamps every frame 1/fps.
 */
export async function encodeH264Stream(opts: EncodeH264StreamOptions): Promise<{ frames: number; bytes: number }> {
  const { width, height, fps, durationSec } = opts;
  if (width % 2 || height % 2) throw new Error(`width and height must be even, got ${width}x${height}`);
  const { first, end } = frameRange(fps, durationSec, opts.from, opts.to);
  if (end <= first) throw new Error('nothing to export: empty time range');
  const picked = await pickVideoCodec(['avc'], width, height, fps, opts.bitrate ?? defaultBitrate(width, height, fps));
  if (!picked) throw new Error(`no WebCodecs H.264 encoder for ${width}x${height}@${fps} in this browser`);
  const config: VideoEncoderConfig = { ...picked.config, avc: { format: 'annexb' } };

  let failure: unknown = null;
  let bytes = 0;
  let pending: Promise<void> = Promise.resolve();
  const encoder = new VideoEncoder({
    output: (chunk) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      bytes += data.byteLength;
      // Chain deliveries so they stay in order even when onData is async.
      pending = pending.then(() => opts.onData(data)).catch((err) => {
        failure ??= err;
      });
    },
    error: (err) => {
      failure ??= err;
    },
  });
  encoder.configure(config);
  try {
    await encodeFrames(
      encoder,
      {
        ...opts,
        renderFrame: async (i, t) => {
          await pending;
          await opts.renderFrame(i, t);
        },
      },
      first,
      end,
      () => failure,
    );
    await encoder.flush();
    await pending;
    if (failure) throw failure;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
  return { frames: end - first, bytes };
}
