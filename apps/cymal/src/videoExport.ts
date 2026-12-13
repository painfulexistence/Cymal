import type { ReplayEngine } from '@cymal/music-lite';
import { exportMp4, type ExportMp4Audio } from '@cymal/mp4-exporter';
import type { Application } from 'pixi.js';

export const VIDEO_FPS = 30;
export const VIDEO_WIDTH = 1920;
export const VIDEO_HEIGHT = 1080;
export const VIDEO_BITRATE = 16_000_000;
export const AUDIO_BITRATE = 192_000;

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
}

function clock(sec: number): string {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Render and mux a 1080p `.mp4` entirely client-side with `@cymal/mp4-exporter` (WebCodecs +
 * `mp4-muxer`). No server or ffmpeg, so it works on static hosts such as Cloudflare Pages. Video is
 * H.264 where the browser can encode it, else AV1 or VP9; audio is AAC, else Opus.
 */
export async function renderVideo(opts: RenderVideoOptions): Promise<{ blob: Blob; bytes: number }> {
  const { app, engine, durationSec, audio, onProgress } = opts;
  const fps = opts.fps ?? VIDEO_FPS;
  const frameMs = 1000 / fps;
  const ticker = app.ticker;
  const base = ticker.lastTime;

  onProgress?.(`Rendering video: 0:00 / ${clock(durationSec)} (0%)`);
  const { blob } = await exportMp4({
    canvas: app.canvas,
    width: opts.width ?? VIDEO_WIDTH,
    height: opts.height ?? VIDEO_HEIGHT,
    fps,
    durationSec,
    bitrate: opts.bitrate ?? VIDEO_BITRATE,
    audioBitrate: AUDIO_BITRATE,
    audio,
    renderFrame: (i, timeSec) => {
      engine.setTime(timeSec);
      // One tick of exactly 1/fps: runs the scene's ticks, then the app's render
      ticker.update(base + (i + 1) * frameMs);
    },
    onProgress: ({ frame, totalFrames }) => {
      if (frame === totalFrames) {
        onProgress?.(audio ? 'Encoding audio and muxing MP4 in browser...' : 'Muxing MP4 in browser...');
        return;
      }
      onProgress?.(
        `Rendering video: ${clock(frame / fps)} / ${clock(durationSec)} (${Math.round((frame / totalFrames) * 100)}%)`,
      );
    },
  });
  return { blob, bytes: blob.size };
}
