/** Repair policy constants shared by the Engine (patch check) and the runtime agent config. Constants only. */
/** The repair agent fixes code, so it may not edit tests, fixtures, test or build configuration, or package.json (scripts decide what tests run). Relies on the Kiro CLI honoring deniedPaths; listed for security review. */
export const REPAIR_DENIED_WRITE_GLOBS = [
  '**/*.test.*',
  '**/*.spec.*',
  '**/test/**',
  '**/tests/**',
  '**/__tests__/**',
  '**/__mocks__/**',
  '**/fixtures/**',
  '**/e2e/**',
  '**/vitest*.config.*',
  '**/vite.config.*',
  '**/jest.config.*',
  '**/playwright*.config.*',
  '**/tsconfig*.json',
  '**/eslint.config.*',
  '**/package.json',
] as const;
