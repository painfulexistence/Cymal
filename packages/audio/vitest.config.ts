import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// The tests need Web Audio, AudioWorklets and Web Workers: they run in a real browser. `channel: 'chrome'`
// launches the installed Google Chrome rather than Playwright's Chromium (nothing to download); CHROME_PATH
// points at another Chrome or Chromium instead (e.g. Linux CI). Each test file gets a fresh page, which
// fresh-export.test.mjs and voicing-oracle.test.mjs rely on.
const chromePath = process.env.CHROME_PATH;
export default defineConfig({
  test: {
    include: ['test/**/*.test.{mjs,ts}'],
    testTimeout: 60_000,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({
        launchOptions: {
          ...(chromePath ? { executablePath: chromePath } : { channel: 'chrome' }),
          args: [
            '--autoplay-policy=no-user-gesture-required',
            // Chromium refuses to start as root on Linux (containers, CI) without this
            ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
          ],
        },
      }),
      instances: [{ browser: 'chromium' }],
    },
  },
});
