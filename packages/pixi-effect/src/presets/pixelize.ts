import { compileFx, fx, fxParam, FxRegistry, registerBuiltinPrimitives } from '@cymal/fxlang';
import type { FxEffectOptions, FxPassList } from '@cymal/fxlang/types';
import { FxEffect } from '../runtime/FxEffect';

function ensurePrimitives(): void {
  if (!FxRegistry.has('pixelOutline')) {
    registerBuiltinPrimitives(FxRegistry);
  }
}

export interface PixelizePresetOptions {
  pixelSize?: number;
  /** RGB hex (e.g. `0x0b0716` or `'#0b0716'`). */
  outlineColor?: number | string;
  outlineStrength?: number;
}

export function hexToRgbaVec4(hex: number | string, alpha: number): [number, number, number, number] {
  const n = typeof hex === 'number' ? hex : Number.parseInt(hex.replace('#', ''), 16);
  const safe = Number.isFinite(n) ? n : 0x0b0716;
  return [((safe >> 16) & 255) / 255, ((safe >> 8) & 255) / 255, (safe & 255) / 255, alpha];
}

/**
 * Compiles the pixelization + 1-block alpha silhouette outline preset from the `pixelOutline` primitive.
 * Compiles to 1 single GPU pass with zero intermediate targets.
 */
export function createPixelizePassList(options: PixelizePresetOptions = {}): FxPassList {
  ensurePrimitives();
  const pixelSize = Math.max(1, options.pixelSize ?? 5);
  const outlineStrength = options.outlineStrength ?? 0.92;
  const outlineVec4 = hexToRgbaVec4(options.outlineColor ?? 0x0b0716, outlineStrength);

  return compileFx(
    fx
      .src()
      .pixelOutline(
        fxParam('pixel_size', pixelSize, 'f32'),
        fxParam('outline_color', outlineVec4, 'vec4'),
      ),
  );
}

export function createPixelizeEffect(
  options: PixelizePresetOptions = {},
  effectOptions: FxEffectOptions = {},
): FxEffect {
  return new FxEffect(createPixelizePassList(options), {
    antialias: 'off',
    ...effectOptions,
  });
}
