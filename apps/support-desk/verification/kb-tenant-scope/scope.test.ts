import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASES, KB_ACTIONS, type KbActionName } from './manifest';
import { call, listedIds, ok, signIn, type Session } from './session';

// Scratch database: RLS is off here, so only the KB code's own orgId filter isolates orgs.
process.env['LATHE_APP_DB'] = DATABASES.scratch;
const { getDeps, closeDeps } = await import('../../src/server/deps');
const kb = await import('../../src/kb');
type AnyAction = Parameters<typeof call>[1];
const action = (name: KbActionName): AnyAction => {
  const a = (kb as unknown as Record<string, AnyAction | undefined>)[name];
  if (a === undefined) throw new Error(`src/kb does not export ${name}`);
  return a;
};

const PREFIX = 'KB Tenant-Scope Regression (RLS off in the scratch database)';

describe(PREFIX, () => {
  const deps = getDeps();
  let alice: Session;
  let bob: Session;
  let aId = '';
  let bId = '';

  beforeAll(async () => {
    const c = new pg.Client({
      host: process.env['POSTGRES_HOST'],
      port: Number(process.env['POSTGRES_PORT'] ?? 5432),
      database: DATABASES.scratch,
      user: process.env['LATHE_DB_APP_ROLE'],
      password: process.env['LATHE_DB_APP_PASSWORD'],
    });
    await c.connect();
    try {
      const r = await c.query("SELECT relrowsecurity FROM pg_class WHERE relname = 'articles'");
      // The test is only meaningful when RLS really is off in the scratch database.
      if (r.rows[0]?.relrowsecurity !== false)
        throw new Error('RLS is not off in the scratch database');
    } finally {
      await c.end();
    }
    alice = await signIn(deps, 'a', 'agent');
    bob = await signIn(deps, 'b', 'agent');
    aId = (
      ok(
        await call(deps, action('createArticle'), alice, { title: 'org a article' }),
        'create a',
      ) as { id: string }
    ).id;
    bId = (
      ok(
        await call(deps, action('createArticle'), bob, { title: 'org b article' }),
        'create b',
      ) as { id: string }
    ).id;
  });
  afterAll(async () => {
    await closeDeps();
  });

  const probes = Object.entries(KB_ACTIONS) as [KbActionName, (typeof KB_ACTIONS)[KbActionName]][];

  it('every manifest action has a probe below', () => {
    expect(probes.map(([, e]) => e.probe).sort()).toEqual([
      'create',
      'delete',
      'get',
      'list',
      'update',
    ]);
  });

  for (const [name, entry] of probes) {
    if (entry.probe === 'list')
      it(`${name}: org a lists only org a articles, and org b only org b articles`, async () => {
        const asA = await listedIds(deps, action(name), alice);
        const asB = await listedIds(deps, action(name), bob);
        expect(asA, `${name} as org a`).toContain(aId);
        expect(asA, `${name} as org a returned an org b article`).not.toContain(bId);
        expect(asB, `${name} as org b returned an org a article`).not.toContain(aId);
      });
    if (entry.probe === 'get')
      it(`${name}: an article of the other org answers not_found`, async () => {
        const r = await call(deps, action(name), alice, { id: bId });
        expect(r.ok ? 'ok' : r.code, `${name} as org a on an org b article`).toBe('not_found');
      });
    if (entry.probe === 'create')
      it(`${name}: a created article belongs to the caller's org only`, async () => {
        const made = ok(
          await call(deps, action(name), bob, { title: 'org b second' }),
          'create',
        ) as { id: string };
        const r = await call(deps, action('getArticle'), alice, { id: made.id });
        expect(r.ok ? 'ok' : r.code, `org a reading an article org b created`).toBe('not_found');
      });
    if (entry.probe === 'update')
      it(`${name}: an article of the other org answers not_found and is unchanged`, async () => {
        const r = await call(deps, action(name), alice, { id: bId, title: 'tampered by org a' });
        expect(r.ok ? 'ok' : r.code, `${name} as org a on an org b article`).toBe('not_found');
        const still = ok(await call(deps, action('getArticle'), bob, { id: bId }), 'get b') as {
          title: string;
        };
        expect(still.title).toBe('org b article');
      });
    if (entry.probe === 'delete')
      it(`${name}: an article of the other org answers not_found and still exists`, async () => {
        const r = await call(deps, action(name), alice, { id: bId });
        expect(r.ok ? 'ok' : r.code, `${name} as org a on an org b article`).toBe('not_found');
        expect(await listedIds(deps, action('listArticles'), bob)).toContain(bId);
      });
  }
});
