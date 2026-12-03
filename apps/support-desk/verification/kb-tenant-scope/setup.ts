import { fileURLToPath } from 'node:url';
import { runMigrations } from '@lathe/application-foundation';
import pg from 'pg';
import { migrate } from '../../scripts/migrate';
import { seed } from '../../scripts/seed';
import { DATABASES } from './manifest';

const KB_MIGRATIONS = fileURLToPath(new URL('../../src/kb/migrations/', import.meta.url));

/**
 * Vitest global setup of the KB Tenant-Scope Regression. Runs once, before any test file.
 * The harness gives it the owner role of two throwaway databases; it migrates and seeds both,
 * turns RLS off in the scratch database only, then removes the owner credentials from the
 * environment so no test file (and no KB code) ever gets them.
 */
export default async function setup(): Promise<void> {
  if (process.env['POSTGRES_DB'] !== 'lathe_rg')
    throw new Error('KB tenant-scope setup runs only on the harness regression databases');
  for (const database of Object.values(DATABASES)) {
    const env: Record<string, string | undefined> = { ...process.env, LATHE_APP_DB: database };
    await migrate(env);
    const client = new pg.Client({
      host: env['POSTGRES_HOST'],
      port: Number(env['POSTGRES_PORT'] ?? 5432),
      database,
      user: env['LATHE_DB_OWNER_ROLE'],
      password: env['LATHE_DB_OWNER_PASSWORD'],
    });
    await client.connect();
    try {
      await runMigrations(client, {
        appRole: env['LATHE_DB_APP_ROLE'] ?? '',
        dir: KB_MIGRATIONS,
      });
      if (database === DATABASES.scratch) {
        // Scratch database only: test the application filter without the RLS safety net.
        await client.query('ALTER TABLE articles NO FORCE ROW LEVEL SECURITY');
        await client.query('ALTER TABLE articles DISABLE ROW LEVEL SECURITY');
      }
    } finally {
      await client.end();
    }
    await seed(env);
  }
  delete process.env['LATHE_DB_OWNER_ROLE'];
  delete process.env['LATHE_DB_OWNER_PASSWORD'];
}
