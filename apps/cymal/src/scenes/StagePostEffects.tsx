import {
  compileFxSource,
  FxEffect,
  FxScenePlayer,
  PostStack,
  StageFeatureSmoother,
  type CompiledFxLive,
} from '@cymal/pixi-effect';
import type { IAudioEngine } from '@cymal/music-lite';
import { extend, useTick } from '@pixi/react';
import { Container } from 'pixi.js';
import { useEffect, useRef, type ReactNode } from 'react';
import type { VisualPresetId } from '../types';

extend({ Container });

type ScriptedPresetId = Exclude<VisualPresetId, 'none'>;

// The visual presets (the scripts in VISUAL_PRESET_SCRIPTS, with the palette, lighting and terrain constants they
// use) are works by painfulexistence, licensed under CC BY-NC-SA 4.0
// (https://creativecommons.org/licenses/by-nc-sa/4.0/), not under the AGPL that covers the rest of Cymal.
// Each script states its title and license in its first lines, so the notice stays with a copy of it.

// The 3D presets' looks, spelled out as primitive params (fxlang primitives carry no preset colours).
// Cosine palettes: a + b * cos(2*pi*(c * t + d)); `.a` unused.
const cosinePalette = (a: string, b: string, c: string, d: string) =>
  `paletteA: [${a}, 1.0], paletteB: [${b}, 1.0], paletteC: [${c}, 1.0], paletteD: [${d}, 1.0]`;
const DONUT_PALETTE = cosinePalette('0.746, 0.815, 0.846', '0.195, 0.283, 0.187', '1.093, 1.417, 1.405', '5.435, 2.400, 5.741');
const TIME_TRAVEL_PALETTE = cosinePalette('0.288, 0.303, 0.466', '0.806, 0.664, 0.998', '1.253, 0.992, 1.569', '3.379, 3.574, 3.026');
const HILLSHADE_PALETTE = cosinePalette('0.420, 0.696, 0.625', '0.791, 0.182, 0.271', '0.368, 0.650, 0.103', '0.913, 3.624, 0.320');
/** `.march()` lighting for the tunnels: depth-shaded, a dim light ahead, warm / magenta / green materials. */
const TUNNEL_LIGHTING =
  'depthShade: 1.0, lightPos: [0.0, 2.0, 10.5, 0.0], lightColor: [0.5, 0.5, 0.5, 1.0], ' +
  'material0: [1.0, 0.8, 0.5, 1.0], material1: [0.8, 0.3, 0.6, 1.0], material2: [0.3, 0.6, 0.4, 1.0]';
const HILLSHADE_TERRAIN =
  'bobAmp: 0.65, bobRate: 0.18, skySpeed: 0.03, paletteGain: 0.72, ' +
  'groundColor: [0.3, 0.6, 0.4, 1.0], lightColor: [0.5, 0.5, 0.5, 1.0], rim: 0.4';

export const VISUAL_PRESET_SCRIPTS: Record<ScriptedPresetId, string> = {
  donut: `
    // "Donut" by painfulexistence
    // CC BY-NC-SA 4.0: https://creativecommons.org/licenses/by-nc-sa/4.0/
    speed = () => 0.7 + m.energy * 1.1 + m.kick * 0.65
    torusSdf(0.1, 0.075)
      .repeat()
      .scrollZ(() => 0.5 * (m.bpm / 120))
      .union(sphereSdf(4.0).translate(0, 0, 20))
      .union(planeSdf(-5.0))
      .waveY(5.2, () => 0.18 + m.kick * 0.14, 1.5707963)
      .swirl(() => 0.22 + m.bass * 0.10)
      .march({
        fog: 0.0002,
        acidFreq: () => 5.0 + m.snare * 0.12,
        skyColor: [0.835, 1.0, 1.0, 1.0],
        paletteGain: 0.75,
        ${DONUT_PALETTE},
        ${TUNNEL_LIGHTING},
      })
      .scale(() => 1.0 + m.kick * 0.09 + m.bass * 0.03)
      .hue(() => m.melody)
      .filmGrain(0.035, 24.0)
      .out()
  `,
  'time-travel': `
    // "Time Travel" by painfulexistence
    // CC BY-NC-SA 4.0: https://creativecommons.org/licenses/by-nc-sa/4.0/
    speed = () => 0.7 + m.energy * 1.1 + m.kick * 0.65
    boxFrameSdf(0.1, 0.025)
      .repeat()
      .scrollZ(() => 0.5 * (m.bpm / 120))
      .union(octahedronSdf(4.0).translate(0, 0, 20))
      .union(planeSdf(-5.0))
      .waveY(2.2, () => 0.015 + m.kick * 0.05)
      .swirl(() => 0.22 + m.bass * 0.10)
      .march({
        fog: 0.0001,
        acidFreq: () => 100.0 + m.snare * 0.20,
        paletteGain: 0.5,
        ${TIME_TRAVEL_PALETTE},
        ${TUNNEL_LIGHTING},
        skyColor: [1.0, 1.0, 1.0, 1.0],
      })
      .scale(() => 1.0 + m.kick * 0.10 + m.bass * 0.03)
      .hue(() => m.melody)
      .filmGrain(0.03, 24.0)
      .out()
  `,
  hillshade: `
    // "Hillshade" by painfulexistence
    // CC BY-NC-SA 4.0: https://creativecommons.org/licenses/by-nc-sa/4.0/
    speed = () => 0.7 + m.energy * 1.1 + m.kick * 0.65
    fbm(5, 0.5, 2.0)
      .heightMarch({
        maxSteps: 72,
        maxDist: 75.0,
        speed: () => 5.0 * (m.bpm / 120),
        altitude: () => 5.6 - m.bass * 0.9 + m.kick * 0.55,
        fog: 0.00022,
        ${HILLSHADE_PALETTE},
        ${HILLSHADE_TERRAIN},
      })
      .scale(() => 1.0 + m.kick * 0.075 + m.bass * 0.025)
      .hue(() => m.melody)
      .filmGrain(0.08, 24.0)
      .out()
  `,
  'love-exposure': `
    // "Love Exposure" by painfulexistence
    // CC BY-NC-SA 4.0: https://creativecommons.org/licenses/by-nc-sa/4.0/
    speed = () => 0.7 + m.energy * 1.1 + m.kick * 0.65
    vnoise(() => 7.0 - m.bass * 1.2, () => 0.2 * (m.bpm / 120))
      .heightmapNormal(0.002, 0.14)
      .normalColor('yzx')
      .heartbeat(() => 0.6 + m.kick * 1.35 + m.snare * 0.5, 2.47, 1.5, 0.1)
      .scale(() => 1.0 + m.kick * 0.09)
      .hue(() => m.melody)
      .out()
  `,
};

const PASSTHROUGH_LIVE = compileFxSource('src().out()');

interface StagePostEffectsProps {
  engine: IAudioEngine;
  preset: VisualPresetId;
  /** The code's own visual: when present it is shown instead of `preset`. */
  codeVisual?: CompiledFxLive | null;
  /** Told, in words for the person, when a picture the code brings along (`s0.initImage(url)`) could not be loaded. */
  onPictureError?: (message: string) => void;
  children: ReactNode;
}

export function StagePostEffects({ engine, preset, codeVisual = null, onPictureError, children }: StagePostEffectsProps) {
  const containerRef = useRef<Container | null>(null);
  const stackRef = useRef<PostStack | null>(null);
  const presetRef = useRef(preset);
  presetRef.current = preset;
  const codeVisualRef = useRef(codeVisual);
  codeVisualRef.current = codeVisual;
  const onPictureErrorRef = useRef(onPictureError);
  onPictureErrorRef.current = onPictureError;

  const playerRef = useRef<FxScenePlayer | null>(null);
  /** What the player shows: a preset id, or the code's compiled visual. */
  const activeScriptIdRef = useRef<ScriptedPresetId | CompiledFxLive | null>(null);
  const smootherRef = useRef(new StageFeatureSmoother());

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const stack = new PostStack();
    const effect = new FxEffect(PASSTHROUGH_LIVE.passList, { time: 'manual' });
    effect.onTextureError = (name, error) => {
      console.warn(`[stage] could not load the picture of "${name}"`, error);
      onPictureErrorRef.current?.(`The picture of ${name} could not be loaded: check its address, and that its site lets other sites read the file.`);
    };
    stack.add('scripted', effect, false);
    stack.attach(container);
    stackRef.current = stack;
    playerRef.current = new FxScenePlayer(effect, PASSTHROUGH_LIVE);
    return () => {
      stack.destroy(true);
      stackRef.current = null;
      playerRef.current = null;
      activeScriptIdRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (codeVisual) {
      if (activeScriptIdRef.current === codeVisual) return;
      activeScriptIdRef.current = codeVisual;
      playerRef.current?.setLive(codeVisual);
      return;
    }
    if (preset === 'none') return;
    if (activeScriptIdRef.current === preset) return;
    const script = VISUAL_PRESET_SCRIPTS[preset];
    if (!script) return;
    const compiled = compileFxSource(script);
    activeScriptIdRef.current = preset;
    playerRef.current?.setLive(compiled);
  }, [preset, codeVisual]);

  useTick((ticker) => {
    const stack = stackRef.current;
    if (!stack) return;
    const dt = Math.min(ticker.deltaMS / 1000, 0.05);

    // Advance audio feature envelopes once per frame
    const f = engine.getFeatures(dt);

    const scriptedActive =
      activeScriptIdRef.current !== null && (codeVisualRef.current !== null || presetRef.current !== 'none');
    stack.setEnabled('scripted', scriptedActive);
    if (!scriptedActive) return;

    const fxEffect = stack.get('scripted');
    if (!fxEffect) return;
    const { ctx, songSeconds } = smootherRef.current.update(f, dt);
    playerRef.current?.step(dt, songSeconds, ctx);
  });

  return (
    <pixiContainer ref={containerRef} label="StagePostEffects">
      {children}
    </pixiContainer>
  );
}
