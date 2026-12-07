import {
  compileFxSource,
  FxEffect,
  PostStack,
  type CompiledFxLive,
} from '@cymal/pixi-effect';
import type { IAudioEngine } from '@cymal/music-lite';
import { extend, useTick } from '@pixi/react';
import { Container } from 'pixi.js';
import { useEffect, useRef, type ReactNode } from 'react';
import type { VisualPresetId } from '../types';

extend({ Container });

type ScriptedPresetId = Exclude<VisualPresetId, 'none'>;

export const VISUAL_PRESET_SCRIPTS: Record<ScriptedPresetId, string> = {
  donut: `
    src()
      .blend(
        donut(
          () => 0.5 * (bpm / 120),
          () => 0.22 + bass * 0.10,
          () => 0.18 + kick * 0.14,
          () => 5.0 + snare * 0.12
        )
          .scale(() => 1.0 + kick * 0.09 + bass * 0.03)
          .hue(() => melody)
          .filmGrain(0.035, 24.0),
        () => blend
      )
      .out()
  `,
  'time-travel': `
    src()
      .blend(
        timeTravel(
          () => 0.5 * (bpm / 120),
          () => 0.22 + bass * 0.10,
          () => 0.015 + kick * 0.05,
          () => 100.0 + snare * 0.20
        )
          .scale(() => 1.0 + kick * 0.10 + bass * 0.03)
          .hue(() => melody)
          .filmGrain(0.03, 24.0),
        () => blend
      )
      .out()
  `,
  summertime: `
    src()
      .blend(
        summertime(
          () => 5.0 * (bpm / 120),
          () => 5.6 - bass * 0.9 + kick * 0.55,
          0.00022
        )
          .scale(() => 1.0 + kick * 0.075 + bass * 0.025)
          .hue(() => melody)
          .filmGrain(0.08, 24.0),
        () => blend
      )
      .out()
  `,
  'love-exposure': `
    src()
      .blend(
        loveExposure(
          () => 7.0 - bass * 1.2,
          () => 0.2 * (bpm / 120),
          () => 0.6 + kick * 1.35 + snare * 0.5
        )
          .scale(() => 1.0 + kick * 0.09)
          .hue(() => melody),
        () => blend
      )
      .out()
  `,
};

const PASSTHROUGH_LIVE = compileFxSource('src().out()');

interface StagePostEffectsProps {
  engine: IAudioEngine;
  preset: VisualPresetId;
  children: ReactNode;
}

export function StagePostEffects({ engine, preset, children }: StagePostEffectsProps) {
  const containerRef = useRef<Container | null>(null);
  const stackRef = useRef<PostStack | null>(null);
  const presetRef = useRef(preset);
  presetRef.current = preset;

  const activeLiveRef = useRef<CompiledFxLive>(PASSTHROUGH_LIVE);
  const activeScriptIdRef = useRef<ScriptedPresetId | null>(null);
  const scriptedBlendRef = useRef(0);
  const elapsedRef = useRef(0);
  const generatorTimeRef = useRef(0);
  const hueDriftRef = useRef(0);
  const melodyRef = useRef(0);
  const smoothAudioRef = useRef({ energy: 0, bass: 0, kick: 0, snare: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const stack = new PostStack();
    stack.add('scripted', new FxEffect(PASSTHROUGH_LIVE.passList, { time: 'manual' }), false);
    stack.attach(container);
    stackRef.current = stack;
    return () => {
      stack.destroy(true);
      stackRef.current = null;
      activeLiveRef.current = PASSTHROUGH_LIVE;
      activeScriptIdRef.current = null;
      scriptedBlendRef.current = 0;
    };
  }, []);

  useEffect(() => {
    if (preset === 'none') return;
    if (activeScriptIdRef.current === preset) return;
    const script = VISUAL_PRESET_SCRIPTS[preset];
    if (!script) return;
    const compiled = compileFxSource(script);
    activeLiveRef.current = compiled;
    activeScriptIdRef.current = preset;
    stackRef.current?.get('scripted')?.setPassList(compiled.passList);
  }, [preset]);

  useTick((ticker) => {
    const stack = stackRef.current;
    if (!stack) return;
    const dt = Math.min(ticker.deltaMS / 1000, 0.05);
    elapsedRef.current += dt;

    // Advance audio feature envelopes once per frame
    const f = engine.getFeatures(dt);

    const activePreset = presetRef.current;
    const isScripted = activePreset !== 'none';
    const smooth = 1 - Math.exp(-6.5 * dt);
    scriptedBlendRef.current += ((isScripted ? 1 : 0) - scriptedBlendRef.current) * smooth;

    const scriptedActive = scriptedBlendRef.current > 0.005 && activeScriptIdRef.current !== null;
    stack.setEnabled('scripted', scriptedActive);
    if (!scriptedActive) return;

    hueDriftRef.current += dt * (0.35 + f.energy * 0.9);

    // Compute smooth melody value from active lead/pitched orbit MIDI + melody envelope
    let leadMidi = 0;
    let bestScore = -1;
    for (const orbit of Object.values(f.orbits)) {
      if (orbit.midi > 0) {
        const score = orbit.midi * 0.02 + orbit.env;
        if (score > bestScore) {
          bestScore = score;
          leadMidi = orbit.midi;
        }
      }
    }
    const pitchNorm = leadMidi > 0 ? ((leadMidi - 48) % 24) / 24 : 0;
    const targetMelody = leadMidi > 0
      ? pitchNorm * 0.55 + f.melody * 0.25
      : f.melody * 0.35 + Math.sin(hueDriftRef.current * 0.4) * 0.08;
    melodyRef.current += (targetMelody - melodyRef.current) * (1 - Math.exp(-5.5 * dt));

    const fxEffect = stack.get('scripted');
    if (fxEffect) {
      const s = smoothAudioRef.current;
      const follow = (cur: number | undefined, target: number | undefined, atkRate: number, relRate: number) => {
        const c = typeof cur === 'number' && Number.isFinite(cur) ? cur : 0;
        const t = typeof target === 'number' && Number.isFinite(target) ? target : 0;
        const rate = t > c ? atkRate : relRate;
        return c + (t - c) * (1 - Math.exp(-rate * dt));
      };
      s.energy = follow(s.energy, f.energy, 10, 3.5);
      s.bass = follow(s.bass, f.bass, 14, 4.0);
      s.kick = follow(s.kick, f.kick, 24, 5.5);
      s.snare = follow(s.snare, f.snare, 22, 5.0);

      const id = activeScriptIdRef.current;
      const isMonotonicGen =
        id === 'donut' || id === 'time-travel' || id === 'summertime' || id === 'love-exposure';
      if (isMonotonicGen) {
        generatorTimeRef.current += dt * (0.7 + s.energy * 1.1 + s.kick * 0.65);
        fxEffect.time = generatorTimeRef.current;
      } else {
        fxEffect.time = elapsedRef.current;
      }

      activeLiveRef.current.apply(fxEffect.params, {
        time: fxEffect.time,
        bpm: f.bpm || 120,
        energy: s.energy,
        bass: s.bass,
        kick: s.kick,
        snare: s.snare,
        hat: f.hat,
        melody: melodyRef.current,
        blend: scriptedBlendRef.current,
      });
    }
  });

  return (
    <pixiContainer ref={containerRef} label="StagePostEffects">
      {children}
    </pixiContainer>
  );
}
