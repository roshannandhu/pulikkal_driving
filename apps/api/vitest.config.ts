import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineWorkersConfig, readD1Migrations } from '@cloudflare/vitest-pool-workers/config';

const apiDir = path.dirname(fileURLToPath(import.meta.url));

export default defineWorkersConfig(async () => {
  const centralMigrations = await readD1Migrations(path.join(apiDir, 'migrations/central'));
  const branchMigrations = await readD1Migrations(path.join(apiDir, 'migrations/branch'));

  return {
    test: {
      name: 'api',
      testTimeout: 30000,
      poolOptions: {
        workers: {
          wrangler: { configPath: './wrangler.jsonc' },
          miniflare: {
            bindings: {
              CENTRAL_MIGRATIONS: centralMigrations,
              BRANCH_MIGRATIONS: branchMigrations,
              ENV: 'local',
              APP_ORIGIN: 'http://localhost:5173',
              GOOGLE_WEB_CLIENT_ID: 'test-google-client-id.apps.googleusercontent.com',
            },
          },
        },
      },
    },
  };
});
