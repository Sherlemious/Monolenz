import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/global-setup.ts'],
    setupFiles: ['tests/setup.ts'],
    // Every test uses its own users, so files can share one database in parallel.
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
