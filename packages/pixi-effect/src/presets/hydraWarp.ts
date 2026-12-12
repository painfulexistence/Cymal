import { compileFx, fx, fxParam, FxRegistry, registerBuiltinPrimitives } from '@cymal/fxlang';
import type { FxEffectOptions, FxPassList } from '@cymal/fxlang/types';
import { FxEffect } from '../runtime/FxEffect';

function ensurePrimitives(): void {
  if (!FxRegistry.has('chromaShift')) {
    registerBuiltinPrimitives(FxRegistry);
  }
}

export interface HydraWarpParams {
  time?: number;
  amount: number;
  scalePulse: number;
  modulate: number;
  chromaShift: number;
  kaleid: number;
  hueShift: number;
  focusX?: number;
  focusY?: number;
}

/**
 * Compiles the optical Hydra-style warp preset from composable clean-room primitives:
 * `chromaShift` + `tintedEcho(scale)` + `waveWarp` + `kaleid` + `scale` + `hue` + `scanlines` + `blend(src)`.
 *
 * The compiler fuses the entire graph into **1 single GPU pass** with zero intermediate targets.
 */
export function createHydraWarpPassList(): FxPassList {
  ensurePrimitives();
  const focus = fxParam('focus_uv', [0.5, 0.5], 'vec2');
  // Hydra's scale takes its centre as two floats (offsetX, offsetY).
  const focusX = fxParam('focus_x', 0.5, 'f32');
  const focusY = fxParam('focus_y', 0.5, 'f32');
  const chromaLayer = fx.src().chromaShift(fxParam('chroma', 0, 'f32'), focus);
  const echoLayer = fx.src().scale(fxParam('echo_scale', 1.0395, 'f32'), 1, 1, focusX, focusY);

  const wet = chromaLayer
    .tintedEcho(echoLayer, fxParam('echo_amount', 0.28, 'f32'))
    .waveWarp(fxParam('wave', 0, 'f32'))
    .kaleid(6, fxParam('kaleid', 0, 'f32'), focus)
    .scale(fxParam('scale', 1.0, 'f32'), 1, 1, focusX, focusY)
    .hue(fxParam('hue', 0, 'f32'))
    .scanlines(fxParam('scan', 0, 'f32'));

  return compileFx(fx.src().blend(wet, fxParam('amount', 0, 'f32')));
}

export function createHydraWarpEffect(options: FxEffectOptions = {}): FxEffect {
  return new FxEffect(createHydraWarpPassList(), {
    time: 'manual',
    antialias: 'off',
    ...options,
  });
}

export function updateHydraWarpEffect(effect: FxEffect, p: HydraWarpParams): void {
  if (p.time !== undefined) effect.time = p.time;
  effect.params.set('p_amount', p.amount);
  effect.params.set('p_scale', 1.0 + p.scalePulse * 0.065);
  effect.params.set('p_kaleid', Math.min(0.42, Math.max(0, p.kaleid)));
  effect.params.set('p_wave', p.modulate * 0.011);
  effect.params.set('p_chroma', p.chromaShift * 0.014);
  effect.params.set('p_echo_scale', 1.0 / Math.max(0.5, 0.962 - p.scalePulse * 0.025));
  effect.params.set('p_echo_amount', 0.28 + p.modulate * 0.22);
  effect.params.set('p_hue', p.hueShift / (Math.PI * 2));
  effect.params.set('p_scan', 0.55 * p.amount);
  if (p.focusX !== undefined && p.focusY !== undefined) {
    effect.params.set('p_focus_uv', [p.focusX, p.focusY]);
    effect.params.set('p_focus_x', p.focusX);
    effect.params.set('p_focus_y', p.focusY);
  }
}
