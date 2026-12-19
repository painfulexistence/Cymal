// Golden test for the demo songs' visuals: still frames of the stage at fixed times, rendered as a video export
// renders them (frame by frame from 0 s, through ReplayEngine; the audio-reactive inputs come from a mix made from
// the song's notes, see notesMix), and compared with the PNGs in __screenshots__ within a tolerance (see below; software WebGL also differs slightly
// between Chrome versions). The PNGs are one set for every platform: vitest.config.ts makes Chrome draw on the CPU everywhere. A change that alters how a demo looks fails here; if it is meant, update the images with
// `pnpm --filter @cymal/playground test -u` and review them.
import { Application, useApplication } from '@pixi/react';
import { noteToMidi, queryOfflineHaps, ReplayEngine, type OfflineHap } from '@cymal/music-lite';
import type { Application as PixiApp, WebGLRenderer } from 'pixi.js';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { compileCodeVisual } from '../scenes/codeVisual';
import { StagePostEffects } from '../scenes/StagePostEffects';
import { VisualPlaygroundScene } from '../scenes/VisualPlaygroundScene';
import { STARTER_TRACKS } from '../starterTracks';

// Small: the frames are drawn on the CPU (vitest.config.ts), where time goes with the pixel count
const WIDTH = 240;
const HEIGHT = 135;
const FPS = 30;
/** The frames compared, in seconds from the start. */
const TIMES = [1, 4];

const SAMPLE_RATE = 48_000;

/**
 * The mix the visual reacts to, made from the song's notes: a decaying sine per note, at its pitch (a low
 * one for drums) and gain. Superdough's own render is not used: some of its oscillators (supersaw, noise)
 * start at random phases inside its audio worklet, so the features, and a visual such as Ink Bloom's that
 * warps with the bass, would differ from run to run. What the demos play is the music golden's job.
 */
function notesMix(haps: readonly OfflineHap[], cps: number, seconds: number): Float32Array {
  const out = new Float32Array(Math.ceil(seconds * SAMPLE_RATE));
  for (const h of haps) {
    const start = Math.round((h.cycleBegin / cps) * SAMPLE_RATE);
    if (start >= out.length) continue;
    const v = h.val as Record<string, unknown>;
    const pitched = v.note !== undefined || v.freq !== undefined;
    const freq = typeof v.freq === 'number' ? v.freq : pitched ? 440 * 2 ** ((noteToMidi(v.note) - 69) / 12) : 60;
    const gain = (typeof v.gain === 'number' ? v.gain : 0.8) * 0.3;
    const length = Math.min(out.length - start, Math.round(Math.min(h.durSec, 0.5) * SAMPLE_RATE));
    for (let i = 0; i < length; i++) {
      out[start + i] += gain * Math.exp((-6 * i) / SAMPLE_RATE / Math.max(0.05, h.durSec)) * Math.sin((2 * Math.PI * freq * i) / SAMPLE_RATE);
    }
  }
  return out;
}

function Ready({ onReady }: { onReady: (app: PixiApp) => void }) {
  const { app, isInitialised } = useApplication();
  useEffect(() => {
    if (isInitialised && app?.renderer) onReady(app);
  }, [app, isInitialised, onReady]);
  return null;
}

/** The export stage (as PlaygroundView mounts it for an MP4), smaller. */
function Stage({ engine, code, onReady }: { engine: ReplayEngine; code: string; onReady: (app: PixiApp) => void }) {
  // Render again once Pixi is ready, as useRenderAfterPixiInit does in the app
  const [, setInits] = useState(0);
  const visual = compileCodeVisual(code);
  return (
    <Application
      onInit={() => setInits((n) => n + 1)}
      width={WIDTH}
      height={HEIGHT}
      background="#050507"
      antialias
      resolution={1}
      autoStart={false}
    >
      <Ready onReady={onReady} />
      <StagePostEffects engine={engine} preset="none" codeVisual={visual.live}>
        <VisualPlaygroundScene />
      </StagePostEffects>
    </Application>
  );
}

describe('demo songs: visual golden', () => {
  test.each(STARTER_TRACKS.map((t) => [t.id, t.code] as const))('%s', async (id, code) => {
    // The song's notes up to the last frame, and a mix made from them: the visual's audio-reactive inputs
    const { cps, bars: songBars } = queryOfflineHaps(code, 120);
    const bars = Math.min(songBars, Math.ceil(Math.max(...TIMES) * cps) + 1);
    const queried = queryOfflineHaps(code, 120, bars);
    const mix = notesMix(queried.haps, cps, Math.max(...TIMES) + 1);
    const engine = new ReplayEngine({ channels: [mix, mix], sampleRate: SAMPLE_RATE, haps: queried.haps, cps, code });

    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const still = document.createElement('canvas');
    still.width = WIDTH;
    still.height = HEIGHT;
    still.style.display = 'block';
    document.body.append(still);
    try {
      const app = await new Promise<PixiApp>((resolve) => root.render(<Stage engine={engine} code={code} onReady={resolve} />));
      // Let the stage's effects attach and compile the visual, as the export does
      await new Promise((r) => setTimeout(r, 100));

      const gl = (app.renderer as WebGLRenderer).gl;
      const pixel = new Uint8Array(4);
      const frameMs = 1000 / FPS;
      const base = app.ticker.lastTime;
      const last = Math.round(Math.max(...TIMES) * FPS);
      for (let i = 0; i <= last; i++) {
        engine.setTime(i / FPS);
        app.ticker.update(base + (i + 1) * frameMs);
        // Wait for the frame to be drawn. WebGL calls only queue work: without this the loop runs ahead of a
        // slow GPU (CI draws on the CPU), and the screenshot below times out waiting for the queue to empty.
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        const t = TIMES.find((s) => Math.round(s * FPS) === i);
        if (t === undefined) continue;
        // Copied right after the render: the WebGL canvas keeps no frame once the task ends
        still.getContext('2d')!.drawImage(app.canvas, 0, 0, WIDTH, HEIGHT);
        await expect.element(page.elementLocator(still)).toMatchScreenshot(`${id}-${t}s`, {
          comparatorName: 'pixelmatch',
          comparatorOptions: { threshold: 0.2, allowedMismatchedPixelRatio: 0.01 },
        });
      }
    } finally {
      root.unmount();
      host.remove();
      still.remove();
      engine.destroy();
    }
  });
});
