import { defineConfig } from 'vitest/config';

/**
 * KB Tenant-Scope Regression (human-owned, ADR 0008). Run by the verification harness's tests
 * gate, which prepares the two throwaway databases and passes their roles. One process per test
 * file, files in sequence, so each file has its own database connection pool.
 */
export default defineConfig({
  test: {
    name: '@lathe/support-desk:kb-scope',
    include: ['verification/kb-tenant-scope/**/*.test.ts'],
    globalSetup: ['verification/kb-tenant-scope/setup.ts'],
    pool: 'forks',
    isolate: true,
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
    environment: 'node',
  },
});
