import path from 'node:path';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

// Two projects: the unit tests in Node, and the demo songs' golden tests (src/golden) in Chromium, where the
// music engine and the stage's WebGL run as they do in the app. CHROME_PATH picks the browser; else Chrome.
// CYMAL_GOLDEN=0 leaves the golden project out: it takes minutes where WebGL runs on the CPU.
const chromePath = process.env.CHROME_PATH;
const golden = process.env.CYMAL_GOLDEN !== '0';
export default mergeConfig(
  viteConfig,
  defineConfig({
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
          test: { name: 'unit', include: ['src/**/*.test.{ts,tsx}'], exclude: ['src/golden/**'] },
        },
        ...(golden
          ? [
              {
                extends: true,
                test: {
                  name: 'golden',
                  include: ['src/golden/**/*.test.{ts,tsx}'],
                  // A demo renders 121 frames on the CPU. At 240×135 the heaviest takes about 40 s on CI's runners.
                  testTimeout: 120_000,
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
                    instances: [{ browser: 'chromium' }],
                    expect: {
                      toMatchScreenshot: {
                        // no browser or platform in the name: see the launch arguments
                        resolveScreenshotPath: ({ root, testFileDirectory, screenshotDirectory, testFileName, arg, ext }) =>
                          path.resolve(root, testFileDirectory, screenshotDirectory, testFileName, `${arg}${ext}`),
                      },
                    },
                  },
                },
              },
            ]
          : []),
      ],
    },
  }),
);
