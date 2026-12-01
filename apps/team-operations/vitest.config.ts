import { defineConfig } from 'vitest/config';
export default defineConfig({
  // tsconfig keeps `jsx: preserve` for Next.js; tests compile JSX with the React 19 runtime.
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    name: '@lathe/team-operations',
    include: ['src/**/*.test.{ts,tsx}'],
    // Integration tests need a real PostgreSQL and run via `pnpm test:integration`.
    exclude: ['src/**/*.integration.test.ts'],
    environment: 'node',
    css: { modules: { classNameStrategy: 'non-scoped' } },
  },
});
