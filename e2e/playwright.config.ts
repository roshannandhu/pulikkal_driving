import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

/**
 * Browser tests against the local real API (`wrangler dev` + Vite dev server).
 *
 *   pnpm e2e
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export default defineConfig({
  testDir: path.join(root, 'e2e'),
  outputDir: path.join(root, 'node_modules', '.cache', 'e2e-real-results'),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  reporter: [['list']],
  projects: [
    {
      name: 'real-360',
      testMatch: 'real/**/*.spec.ts',
      use: { viewport: { width: 360, height: 740 } },
    },
    {
      name: 'real-768',
      testMatch: 'real/**/*.spec.ts',
      use: { viewport: { width: 768, height: 1024 } },
    },
    {
      name: 'real-1280',
      testMatch: 'real/**/*.spec.ts',
      use: { viewport: { width: 1280, height: 800 } },
    },
  ],
  use: {
    baseURL: 'http://localhost:5184',
    channel: 'chrome',
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    contextOptions: { reducedMotion: 'reduce' },
  },
  webServer: [
    {
      command:
        'node apps/api/scripts/seed-e2e-local.mjs && pnpm --filter @pulikkal/api exec wrangler dev --port 8787 --var "ENV:local" --var "APP_ORIGIN:http://localhost:5184"',
      cwd: root,
      url: 'http://127.0.0.1:8787/api/health',
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: 'pnpm --filter @pulikkal/web exec vite --port 5184 --strictPort',
      cwd: root,
      url: 'http://localhost:5184',
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
