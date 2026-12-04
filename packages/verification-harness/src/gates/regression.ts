import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, posix } from 'node:path';
import pg from 'pg';
import { z } from 'zod';
import { RepoRelativePath, type Finding } from '@lathe/shared-contracts';
import type { CommandRunner } from './process.js';
import { tail } from './process.js';

/**
 * Module regression step of the tests gate (ADR 0008), for example "KB Tenant-Scope
 * Regression". The test files, their vitest config and this policy come from the trusted
 * base commit; an agent patch cannot change them (target paths and the protected-paths gate).
 *
 * The harness, not the app, prepares the database: with the verifier's ephemeral superuser
 * (DATABASE_URL, given to lathe-verify only) it creates an owner role, a non-owner app role
 * (NOBYPASSRLS) and two throwaway databases. The test process gets the owner and app roles
 * and random test secrets, never the superuser. The owner credentials are meant for the
 * suite's global setup (migrations); the suite removes them before any test file runs.
 */
export const RegressionStep = z.strictObject({
  /** Shown in findings and summaries, for example "KB Tenant-Scope Regression". */
  name: z.string().min(3).max(80),
  /** App-relative path that must exist for the step to apply, for example "src/kb". */
  when: z.string().regex(/^[a-z0-9][a-z0-9/_-]*$/),
  /** Arguments for `pnpm`. `{report}` is replaced with the path of the JSON report file. */
  args: z.array(z.string().min(1)).min(1),
  /** The step fails when fewer tests ran. At least 1. */
  minTests: z.number().int().min(1),
});
export type RegressionStep = z.infer<typeof RegressionStep>;

export const REGRESSION_RULE = 'tests.regression';
/** Names of the two databases. The suite refuses to run against any other name. */
export const REGRESSION_DATABASES = { main: 'lathe_rg_kb_main', scratch: 'lathe_rg_kb_scratch' };
const OWNER = 'lathe_rg_owner';
const APP = 'lathe_rg_app';

const Report = z.object({
  numTotalTests: z.number().int().min(0),
  numFailedTests: z.number().int().min(0),
  numPendingTests: z.number().int().min(0).default(0),
  numTodoTests: z.number().int().min(0).default(0),
  testResults: z
    .array(
      z.object({
        assertionResults: z
          .array(
            z.object({
              fullName: z.string(),
              status: z.string(),
              failureMessages: z.array(z.string()).default([]),
            }),
          )
          .default([]),
      }),
    )
    .default([]),
});

const secret = (): string => randomBytes(24).toString('base64url');

/** Creates the roles and the two databases on the ephemeral server. Returns the test env. */
async function prepareDatabases(databaseUrl: string): Promise<Record<string, string>> {
  const url = new URL(databaseUrl);
  const host = url.hostname;
  const port = url.port || '5432';
  const adminDb = decodeURIComponent(url.pathname.replace(/^\//, '')) || 'postgres';
  const ownerPassword = secret();
  const appPassword = secret();
  const connect = async (database: string): Promise<pg.Client> => {
    const c = new pg.Client({
      host,
      port: Number(port),
      database,
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
    });
    await c.connect();
    return c;
  };
  const admin = await connect(adminDb);
  try {
    for (const [role, password] of [
      [OWNER, ownerPassword],
      [APP, appPassword],
    ] as const) {
      const r = admin.escapeIdentifier(role);
      const exists = await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role]);
      if (exists.rowCount === 0) await admin.query(`CREATE ROLE ${r} LOGIN`);
      await admin.query(
        `ALTER ROLE ${r} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${admin.escapeLiteral(password)}`,
      );
    }
    for (const db of Object.values(REGRESSION_DATABASES)) {
      const name = admin.escapeIdentifier(db);
      await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await admin.query(`CREATE DATABASE ${name}`);
    }
  } finally {
    await admin.end();
  }
  // Same grants as the apps' scripts/create-db.ts.
  for (const db of Object.values(REGRESSION_DATABASES)) {
    const c = await connect(db);
    try {
      const name = c.escapeIdentifier(db);
      const owner = c.escapeIdentifier(OWNER);
      const app = c.escapeIdentifier(APP);
      await c.query(`
        REVOKE ALL ON DATABASE ${name} FROM PUBLIC;
        GRANT CONNECT ON DATABASE ${name} TO ${owner}, ${app};
        ALTER SCHEMA public OWNER TO ${owner};
        REVOKE ALL ON SCHEMA public FROM PUBLIC;
        GRANT USAGE ON SCHEMA public TO ${app};
        ALTER DEFAULT PRIVILEGES FOR ROLE ${owner} IN SCHEMA public
          GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${app};
        ALTER DEFAULT PRIVILEGES FOR ROLE ${owner} IN SCHEMA public
          GRANT USAGE, SELECT ON SEQUENCES TO ${app};
      `);
    } finally {
      await c.end();
    }
  }
  return {
    POSTGRES_HOST: host,
    POSTGRES_PORT: port,
    POSTGRES_DB: 'lathe_rg',
    LATHE_DB_OWNER_ROLE: OWNER,
    LATHE_DB_OWNER_PASSWORD: ownerPassword,
    LATHE_DB_APP_ROLE: APP,
    LATHE_DB_APP_PASSWORD: appPassword,
    LATHE_RG_MAIN_DB: REGRESSION_DATABASES.main,
    LATHE_RG_SCRATCH_DB: REGRESSION_DATABASES.scratch,
    BETTER_AUTH_SECRET: secret() + secret(),
    LATHE_TEST_PASSWORD: secret(),
  };
}

export interface RegressionOutcome {
  readonly error?: string;
  readonly findings: Finding[];
  readonly note: string;
}

const finding = (message: string, path: string): Finding => ({
  ruleId: REGRESSION_RULE,
  severity: 'critical',
  message: message.slice(0, 2_000),
  path,
});

/** Repo-relative module folder of a step, `apps/<app>/<when>`, or null when it is not a valid path. */
export function moduleFolder(app: string, when: string): string | null {
  const joined = posix.normalize(posix.join('apps', app, when)).replace(/\/+$/, '');
  const parsed = RepoRelativePath.safeParse(joined);
  return parsed.success ? parsed.data : null;
}

/** Runs one regression step. Any problem that prevents a real result is an error, never a pass. */
export async function runRegression(
  step: RegressionStep,
  app: string,
  appDir: string,
  timeoutMs: number,
  run: CommandRunner,
  reportDir: string,
  databaseUrl: string | undefined = process.env['DATABASE_URL'],
): Promise<RegressionOutcome> {
  const folder = moduleFolder(app, step.when);
  if (folder === null)
    return { error: `${step.name}: invalid module folder`, findings: [], note: '' };
  const find = (m: string): Finding => finding(m, folder);
  if (databaseUrl === undefined || databaseUrl === '')
    return { error: `${step.name}: no database for the regression step`, findings: [], note: '' };
  let env: Record<string, string>;
  try {
    env = await prepareDatabases(databaseUrl);
  } catch (e) {
    return {
      error: `${step.name}: database setup failed (${e instanceof Error ? e.name : 'unknown'})`,
      findings: [],
      note: '',
    };
  }
  const reportFile = join(reportDir, 'regression.json');
  const r = await run({
    cmd: 'pnpm',
    args: step.args.map((a) => a.replaceAll('{report}', reportFile)),
    cwd: appDir,
    timeoutMs,
    env,
  });
  if (r.spawnError !== undefined)
    return { error: `${step.name} could not start: ${r.spawnError}`, findings: [], note: '' };
  if (r.timedOut)
    return {
      findings: [find(`${step.name} timed out after ${timeoutMs} ms`)],
      note: 'timed out',
    };
  let report: z.infer<typeof Report> | null = null;
  try {
    const parsed = Report.safeParse(JSON.parse(await readFile(reportFile, 'utf8')) as unknown);
    report = parsed.success ? parsed.data : null;
  } catch {
    report = null;
  }
  if (report === null)
    return {
      findings: [
        find(
          `${step.name}: no readable report (exit code ${String(r.exitCode)}):\n${tail(r.output, 1_200)}`,
        ),
      ],
      note: 'no report',
    };
  const findings: Finding[] = [];
  const failed = report.testResults.flatMap((f) =>
    f.assertionResults.filter((a) => a.status === 'failed'),
  );
  if (report.numFailedTests > 0 || failed.length > 0) {
    const lines = failed.slice(0, 6).map((a) => {
      const first = (a.failureMessages[0] ?? '').split('\n')[0]?.slice(0, 300) ?? '';
      return `- ${a.fullName}: ${first}`;
    });
    findings.push(
      find(
        `${step.name} failed: ${Math.max(report.numFailedTests, failed.length)} of ${report.numTotalTests} check(s) failed\n${lines.join('\n')}`,
      ),
    );
  }
  if (report.numTotalTests < step.minTests)
    findings.push(
      find(
        `${step.name}: ${report.numTotalTests} check(s) ran, below the floor of ${step.minTests}`,
      ),
    );
  const skipped = report.numPendingTests + report.numTodoTests;
  if (skipped > 0) findings.push(find(`${step.name}: ${skipped} check(s) skipped or todo`));
  if (r.exitCode !== 0 && findings.length === 0)
    findings.push(
      find(`${step.name}: exited with code ${String(r.exitCode)}:\n${tail(r.output, 1_200)}`),
    );
  return {
    findings,
    note:
      findings.length === 0
        ? `${report.numTotalTests} check(s) passed`
        : `${findings.length} finding(s)`,
  };
}
