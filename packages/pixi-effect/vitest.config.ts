import { defineConfig } from 'vitest/config';

// Node unit tests only; the browser suite in gpu-test/ runs with vitest.gpu.config.ts (`pnpm test:gpu`).
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
  },
});
