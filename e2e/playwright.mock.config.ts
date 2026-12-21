import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

/**
 * Browser tests against mock mode (docs/17 §3): the scripted screen check and, from stage F14,
 * the end-to-end flows of docs/13 §10.
 *
 *   pnpm e2e:mock                    every test
 *   pnpm e2e:mock --grep SCR-DUES    one screen
 *
 * The tests drive the Chrome already installed on the machine, so no browser is downloaded.
 * They start their own dev server on port 5183, so a dev server you have open on 5173 is left alone.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5183;

export default defineConfig({
  testDir: path.join(root, 'e2e'),
  outputDir: path.join(root, 'node_modules', '.cache', 'e2e-results'),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: [['list']],
  projects: [
    // The scripted screen check sets its own widths (e2e/screens.ts).
    { name: 'screens', testMatch: 'responsive.spec.ts' },
    // Stage F14: the end-to-end flows of docs/13 section 10 at three widths.
    {
      name: 'flows-360',
      testMatch: 'flows/**/*.spec.ts',
      use: { viewport: { width: 360, height: 740 } },
    },
    {
      name: 'flows-768',
      testMatch: 'flows/**/*.spec.ts',
      use: { viewport: { width: 768, height: 1024 } },
    },
    {
      name: 'flows-1280',
      testMatch: 'flows/**/*.spec.ts',
      use: { viewport: { width: 1280, height: 800 } },
    },
  ],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    // Animations are checked in the galleries; here they would only blur screenshots and measurements.
    contextOptions: { reducedMotion: 'reduce' },
  },
  webServer: {
    command: `pnpm --filter @pulikkal/web exec vite --mode mock --port ${PORT} --strictPort`,
    cwd: root,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
