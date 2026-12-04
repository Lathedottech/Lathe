import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { moduleFolder, runRegression, type RegressionStep } from './regression.js';

const step: RegressionStep = {
  name: 'KB Tenant-Scope Regression',
  when: 'src/kb',
  args: ['exec', 'vitest'],
  minTests: 1,
};
const neverRun = (): Promise<never> => Promise.reject(new Error('must not run'));
const call = (s: RegressionStep, app: string, databaseUrl: string | undefined) =>
  runRegression(s, app, tmpdir(), 1000, neverRun, tmpdir(), databaseUrl);

describe('moduleFolder', () => {
  it('builds the repo-relative module folder', () => {
    expect(moduleFolder('support-desk', 'src/kb')).toBe('apps/support-desk/src/kb');
  });
  it('normalizes doubled and trailing slashes', () => {
    expect(moduleFolder('support-desk', 'src//kb/')).toBe('apps/support-desk/src/kb');
  });
  it.each(['../../x', '../../../x'])('returns null for the invalid app %s', (app) => {
    expect(moduleFolder(app, 'src/kb')).toBeNull();
  });
});

describe('runRegression before any command runs', () => {
  it.each(['../../x', '../../../x'])('reports an invalid module folder for app %s', async (app) => {
    const r = await call(step, app, 'postgres://u:p@127.0.0.1:1/postgres');
    expect(r.error).toContain('invalid module folder');
    expect(r.findings).toEqual([]);
  });
  it('is an error without a database, even for a valid folder', async () => {
    expect((await call(step, 'support-desk', undefined)).error).toMatch(/no database/);
  });
  it('is an error when the database cannot be reached, and does not run the command', async () => {
    const r = await call(step, 'support-desk', 'postgres://u:p@127.0.0.1:1/postgres');
    expect(r.error).toMatch(/database setup failed/);
  });
});

// The timeout, missing-report and failed-test branches only run after prepareDatabases
// has connected to a real Postgres superuser. They are not covered here: mocking pg would
// not test the real step. They are covered by the live verification run.

// Note: the app slug is validated upstream (resolveApp, Slug). moduleFolder itself only rejects
// results that escape the repository root, so '../x' normalizes to 'x/src/kb' and 'Bad App' stays valid.
