import { effectSlangPlugin } from '@cymal/pixi-effect/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [effectSlangPlugin(), react()],
});
