import { effectSlangPlugin } from '@cymal/pixi-effect/vite';
import { defineConfig } from 'vitest/config';

// The fxlang docs read pixi-effect's registry, whose effects import .slang shaders
export default defineConfig({ plugins: [effectSlangPlugin()] });
