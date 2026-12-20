import path from 'node:path';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

// Three projects: the unit tests in Node, and two in Chromium, where the music engine and the stage's WebGL
// run as they do in the app: the demo songs' golden tests (src/golden), and the app driven as a user drives
// it (src/e2e). CHROME_PATH picks the browser; else Chrome.
// CYMAL_GOLDEN=0 leaves the two browser projects out: they take minutes where WebGL runs on the CPU.
const chromePath = process.env.CHROME_PATH;
const golden = process.env.CYMAL_GOLDEN !== '0';

/** A project whose tests run in headless Chrome. */
const browserProject = (name: string, include: string, test: { testTimeout: number }) => ({
  extends: true as const,
  test: {
    name,
    include: [include],
    ...test,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({
        launchOptions: {
          ...(chromePath ? { executablePath: chromePath } : { channel: 'chrome' }),
          args: [
            '--autoplay-policy=no-user-gesture-required',
            // WebGL on the CPU everywhere, as on CI's runners: a machine's own GPU would draw
            // the frames a little differently, and the baselines are one set for every platform
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
          ],
        },
      }),
      instances: [{ browser: 'chromium' as const }],
      expect: {
        toMatchScreenshot: {
          // no browser or platform in the name: see the launch arguments
          resolveScreenshotPath: ({ root, testFileDirectory, screenshotDirectory, testFileName, arg, ext }: Record<string, string>) =>
            path.resolve(root, testFileDirectory, screenshotDirectory, testFileName, `${arg}${ext}`),
        },
      },
    },
  },
});
export default mergeConfig(
  viteConfig,
  defineConfig({
    // For tests that a CI runner cannot pass (src/e2e/export.test.tsx)
    define: { __CI__: JSON.stringify(Boolean(process.env.CI)) },
    // Optimized up front: found mid-run, they would reload the browser tests
    optimizeDeps: {
      include: [
        '@codemirror/autocomplete',
        '@codemirror/lang-javascript',
        '@codemirror/language',
        '@codemirror/state',
        '@codemirror/view',
        '@pixi/react',
        'pixi.js',
        'pixi.js/gif',
        'react-dom/client',
      ],
    },
    test: {
      projects: [
        {
          extends: true,
          test: { name: 'unit', include: ['src/**/*.test.{ts,tsx}'], exclude: ['src/golden/**', 'src/e2e/**'] },
        },
        ...(golden
          ? [
              browserProject('golden', 'src/golden/**/*.test.{ts,tsx}', {
                // A demo renders 121 frames on the CPU. At 240×135 the heaviest takes about 40 s on CI's runners.
                testTimeout: 120_000,
              }),
              browserProject('e2e', 'src/e2e/**/*.test.{ts,tsx}', {
                // An MP4 is rendered at 1080p on the CPU: a second of it takes a minute or two there.
                testTimeout: 300_000,
              }),
            ]
          : []),
      ],
    },
  }),
);
