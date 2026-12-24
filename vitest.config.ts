import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'node',
          environment: 'node',
          include: [
            'packages/**/*.test.ts',
            'ops/**/*.test.ts',
            'apps/mobile/src/lib/**/*.test.ts',
          ],
        },
      },
      'apps/web/vitest.config.ts',
      'apps/api/vitest.config.ts',
      'apps/wa-gateway/vitest.config.ts',
    ],
  },
});
