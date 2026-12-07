import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

const chromePath = process.env.CHROME_PATH;
export default defineConfig({
  test: {
    include: ['test/**/*.test.mjs'],
    testTimeout: 60_000,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({
        launchOptions: {
          ...(chromePath ? { executablePath: chromePath } : { channel: 'chrome' }),
          args: [
            '--autoplay-policy=no-user-gesture-required',
            ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
          ],
        },
      }),
      instances: [{ browser: 'chromium' }],
    },
  },
});
