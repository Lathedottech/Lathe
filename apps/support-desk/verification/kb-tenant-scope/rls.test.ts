import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASES } from './manifest';
import { call, ok, signIn } from './session';

process.env['LATHE_APP_DB'] = DATABASES.main;
const { getDeps, closeDeps } = await import('../../src/server/deps');
const kb = await import('../../src/kb');
const { SEED_ORGS } = await import('../../src/server/seed-data');

const appClient = () =>
  new pg.Client({
    host: process.env['POSTGRES_HOST'],
    port: Number(process.env['POSTGRES_PORT'] ?? 5432),
    database: DATABASES.main,
    user: process.env['LATHE_DB_APP_ROLE'],
    password: process.env['LATHE_DB_APP_PASSWORD'],
  });

describe('KB Tenant-Scope Regression: database RLS (RLS on)', () => {
  let articleId = '';
  beforeAll(async () => {
    const deps = getDeps();
    const alice = await signIn(deps, 'a', 'agent');
    const made = ok(
      await call(deps, kb.createArticle, alice, { title: 'rls probe', body: 'org a' }),
      'create',
    ) as { id: string };
    articleId = made.id;
  });
  afterAll(async () => {
    await closeDeps();
  });

  it('articles has row level security enabled and forced, with a policy', async () => {
    const c = appClient();
    await c.connect();
    try {
      const t = await c.query(
        "SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'articles' AND relkind = 'r'",
      );
      expect(t.rows).toEqual([{ relrowsecurity: true, relforcerowsecurity: true }]);
      const p = await c.query(
        "SELECT count(*)::int AS n FROM pg_policies WHERE tablename = 'articles'",
      );
      expect(p.rows[0].n).toBeGreaterThan(0);
    } finally {
      await c.end();
    }
  });

  it('the RLS policy hides an org a article from the app role acting for org b', async () => {
    const c = appClient();
    await c.connect();
    const visibleAs = async (orgId: string): Promise<number> => {
      await c.query('BEGIN');
      try {
        await c.query("SELECT set_config('app.org_id', $1, true)", [orgId]);
        const r = await c.query('SELECT count(*)::int AS n FROM articles WHERE id = $1', [
          articleId,
        ]);
        return r.rows[0].n as number;
      } finally {
        await c.query('ROLLBACK');
      }
    };
    try {
      expect(await visibleAs(SEED_ORGS.a.id)).toBe(1);
      expect(await visibleAs(SEED_ORGS.b.id)).toBe(0);
    } finally {
      await c.end();
    }
  });
});
