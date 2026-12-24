import type { ReplayEngine } from '@cymal/music-lite';
import { exportMp4, type ExportMp4Audio } from '@cymal/mp4-exporter';
import type { Application } from 'pixi.js';
import { i18n } from './i18n';

export const VIDEO_FPS = 30;
export const AUDIO_BITRATE = 192_000;

export interface VideoSize {
  width: number;
  height: number;
  /** As the Export drawer names it. */
  label: string;
}

/**
 * What a video is rendered at: 1080p, and 720p on a phone. A phone draws every frame on a GPU that plays
 * the heavier demos at 15 to 30 fps at a third of 1080p's pixels; at 720p a frame is less than half the
 * work, and the page stays alive long enough to finish.
 */
export function videoSize(phone: boolean): VideoSize {
  return phone ? { width: 1280, height: 720, label: '720p' } : { width: 1920, height: 1080, label: '1080p' };
}

export type RenderVideoAudio = ExportMp4Audio;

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
  /** Calls the export off (the Export button, while one runs). */
  signal?: AbortSignal;
}

function clock(sec: number): string {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Where a video export is: which frame of how many, and that frame's place in the song. */
export function videoProgress(frame: number, totalFrames: number, fps: number): string {
  const count = (n: number) => n.toLocaleString('en-US');
  return i18n.t('export.renderingVideo', {
    frame: count(frame),
    total: count(totalFrames),
    percent: Math.round((frame / totalFrames) * 100),
    at: clock(frame / fps),
    length: clock(totalFrames / fps),
  });
}

/**
 * Render and mux an `.mp4` entirely client-side with `@cymal/mp4-exporter` (WebCodecs +
 * `mp4-muxer`). No server or ffmpeg, so it works on static hosts such as Cloudflare Pages. Video is
 * H.264 where the browser can encode it, else AV1 or VP9; audio is AAC, else Opus.
 */
export async function renderVideo(opts: RenderVideoOptions): Promise<{ blob: Blob; bytes: number }> {
  const { app, engine, durationSec, audio, onProgress } = opts;
  const fps = opts.fps ?? VIDEO_FPS;
  const frameMs = 1000 / fps;
  const ticker = app.ticker;
  const base = ticker.lastTime;

  const size = videoSize(false);
  onProgress?.(videoProgress(0, Math.ceil(durationSec * fps), fps));
  const { blob } = await exportMp4({
    canvas: app.canvas,
    width: opts.width ?? size.width,
    height: opts.height ?? size.height,
    fps,
    durationSec,
    // left out, the exporter scales 16 Mbit/s at 1080p30 by the pixels a second
    bitrate: opts.bitrate,
    audioBitrate: AUDIO_BITRATE,
    audio,
    signal: opts.signal,
    renderFrame: (i, timeSec) => {
      engine.setTime(timeSec);
      // One tick of exactly 1/fps: runs the scene's ticks, then the app's render
      ticker.update(base + (i + 1) * frameMs);
    },
    onProgress: ({ frame, totalFrames }) => {
      if (frame === totalFrames) {
        onProgress?.(audio ? i18n.t('export.encodingAndMuxing') : i18n.t('export.muxing'));
        return;
      }
      onProgress?.(videoProgress(frame, totalFrames, fps));
    },
  });
  return { blob, bytes: blob.size };
}
