import type { ReplayEngine } from '@cymal/music-lite';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { Application } from 'pixi.js';

export const VIDEO_FPS = 30;
export const VIDEO_WIDTH = 1920;
export const VIDEO_HEIGHT = 1080;
export const VIDEO_BITRATE = 16_000_000;
export const AUDIO_BITRATE = 192_000;

const MAX_ENCODE_QUEUE = 6;
const AUDIO_CHUNK_FRAMES = 4096;

export interface RenderVideoAudio {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
}

export interface RenderVideoOptions {
  app: Application;
  engine: ReplayEngine;
  durationSec: number;
  audio?: RenderVideoAudio;
  fps?: number;
  width?: number;
  height?: number;
  bitrate?: number;
  onProgress?: (label: string) => void;
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => resolve();
    ch.port2.postMessage(null);
  });
}

async function pickAudioCodec(
  sampleRate: number,
  numberOfChannels: number,
): Promise<{ muxerCodec: 'aac' | 'opus'; config: AudioEncoderConfig } | null> {
  if (typeof AudioEncoder === 'undefined') return null;

  const candidates: Array<{ muxerCodec: 'aac' | 'opus'; config: AudioEncoderConfig }> = [
    {
      muxerCodec: 'aac',
      config: {
        codec: 'mp4a.40.2',
        sampleRate,
        numberOfChannels,
        bitrate: AUDIO_BITRATE,
      },
    },
    {
      muxerCodec: 'opus',
      config: {
        codec: 'opus',
        sampleRate,
        numberOfChannels,
        bitrate: AUDIO_BITRATE,
      },
    },
  ];

  for (const c of candidates) {
    try {
      const support = await AudioEncoder.isConfigSupported(c.config);
      if (support.supported) return c;
    } catch {
      // try next codec
    }
  }
  return null;
}

/**
 * Render and mux a 1080p H.264 + AAC/Opus `.mp4` entirely client-side using WebCodecs + `mp4-muxer`.
 * Zero server / ffmpeg dependency — works on static hosts such as Cloudflare Pages.
 */
export async function renderVideo(opts: RenderVideoOptions): Promise<{ blob: Blob; bytes: number }> {
  const { app, engine, durationSec, audio, onProgress } = opts;
  const fps = opts.fps ?? VIDEO_FPS;
  const width = opts.width ?? VIDEO_WIDTH;
  const height = opts.height ?? VIDEO_HEIGHT;

  if (typeof VideoEncoder === 'undefined') {
    throw new Error('WebCodecs VideoEncoder is unavailable in this browser');
  }

  const videoConfig: VideoEncoderConfig = {
    codec: 'avc1.640033',
    width,
    height,
    bitrate: opts.bitrate ?? VIDEO_BITRATE,
    framerate: fps,
    latencyMode: 'quality',
    avc: { format: 'avc' },
  };
  if (!(await VideoEncoder.isConfigSupported(videoConfig)).supported) {
    throw new Error(`H.264 ${width}x${height}@${fps} encoding is not supported in this browser`);
  }

  const audioChoice = audio ? await pickAudioCodec(audio.sampleRate, 2) : null;
  if (audio && !audioChoice) {
    throw new Error('WebCodecs AudioEncoder (AAC/Opus) is unavailable in this browser');
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
    },
    audio:
      audio && audioChoice
        ? {
            codec: audioChoice.muxerCodec,
            numberOfChannels: 2,
            sampleRate: audio.sampleRate,
          }
        : undefined,
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let failure: unknown = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      failure ??= err;
    },
  });
  videoEncoder.configure(videoConfig);

  let audioEncoder: AudioEncoder | null = null;
  if (audio && audioChoice) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        muxer.addAudioChunk(chunk, meta);
      },
      error: (err) => {
        failure ??= err;
      },
    });
    audioEncoder.configure(audioChoice.config);
  }

  const totalFrames = Math.ceil(durationSec * fps);
  const frameMs = 1000 / fps;
  const frameUs = 1e6 / fps;
  const ticker = app.ticker;
  const base = ticker.lastTime;

  try {
    // 1. Encode video frames directly from the offscreen Pixi canvas
    for (let i = 0; i < totalFrames; i++) {
      if (failure) throw failure;
      engine.setTime(i / fps);
      ticker.update(base + (i + 1) * frameMs);
      const frame = new VideoFrame(app.canvas, {
        timestamp: Math.round(i * frameUs),
        duration: Math.round(frameUs),
      });
      videoEncoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();

      while (videoEncoder.encodeQueueSize > MAX_ENCODE_QUEUE) {
        await new Promise((resolve) => videoEncoder.addEventListener('dequeue', resolve, { once: true }));
      }
      if (i % fps === 0) {
        const sec = Math.floor(i / fps);
        onProgress?.(
          `Rendering video: ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} / ${Math.floor(durationSec / 60)}:${String(Math.floor(durationSec % 60)).padStart(2, '0')} (${Math.round((i / totalFrames) * 100)}%)`,
        );
        await yieldToEventLoop();
      }
    }

    // 2. Encode stereo PCM audio track in f32-planar chunks
    if (audio && audioEncoder) {
      onProgress?.('Encoding audio track...');
      const totalSamples = Math.min(audio.left.length, audio.right.length);
      for (let offset = 0; offset < totalSamples; offset += AUDIO_CHUNK_FRAMES) {
        if (failure) throw failure;
        const count = Math.min(AUDIO_CHUNK_FRAMES, totalSamples - offset);
        const planar = new Float32Array(count * 2);
        planar.set(audio.left.subarray(offset, offset + count), 0);
        planar.set(audio.right.subarray(offset, offset + count), count);
        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate: audio.sampleRate,
          numberOfFrames: count,
          numberOfChannels: 2,
          timestamp: Math.round((offset / audio.sampleRate) * 1e6),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
        if (audioEncoder.encodeQueueSize > MAX_ENCODE_QUEUE) {
          await new Promise((resolve) => audioEncoder!.addEventListener('dequeue', resolve, { once: true }));
        }
      }
      await audioEncoder.flush();
    }

    onProgress?.('Muxing MP4 in browser...');
    await videoEncoder.flush();
    if (failure) throw failure;
    muxer.finalize();
  } finally {
    if (videoEncoder.state !== 'closed') videoEncoder.close();
    if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
  }

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  return { blob, bytes: blob.size };
}
