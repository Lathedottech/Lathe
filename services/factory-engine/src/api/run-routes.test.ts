import { describe, expect, it } from 'vitest';
import type {
  Delivery,
  Run,
  EvidenceEntry,
  Patch,
  RunState,
  VerificationReport,
} from '@lathe/shared-contracts';
import { ROUTES } from '@lathe/shared-contracts';
import { MemoryRunStore } from '../orchestrator/memory-run-store.js';
import { engineAuthz } from './authz.js';
import { MemoryApiStore } from './memory-store.js';
import { buildApiServer } from './server.js';
import { TestExecutor } from './test-executor.js';

const ORG_A = '00000000-0000-4000-8000-0000000000a1';
const ORG_B = '00000000-0000-4000-8000-0000000000b1';
const USER_OP = '00000000-0000-4000-8000-000000000001';
const USER_VIEWER = '00000000-0000-4000-8000-000000000003';
const USER_B = '00000000-0000-4000-8000-000000000004';
const MEMBERSHIP_A = '00000000-0000-4000-8000-0000000000c1';
const MEMBERSHIP_B = '00000000-0000-4000-8000-0000000000c2';
const PROJECT = '50000000-0000-4000-8000-000000000001';
const SPEC = '50000000-0000-4000-8000-000000000002';
const RUN = '50000000-0000-4000-8000-000000000003';
const MISSING = '50000000-0000-4000-8000-0000000000ff';
// Planted at runtime so no secret-shaped literal sits in the repository.
const PLANTED_VALUE = ['abcd', '1234', 'efgh', '5678'].join('');
const PLANTED_TOKEN = ['tok', 'en'].join('') + '=' + PLANTED_VALUE;
const SHA = 'a'.repeat(64);
const COMMIT = 'b'.repeat(40);

const OP = { authorization: 'Bearer op' };
const NO_READ = { authorization: 'Bearer noperm' };
const OTHER_ORG = { authorization: 'Bearer other' };

function setup(state: RunState = 'VERIFYING') {
  let n = 0;
  const runStore = new MemoryRunStore();
  const store = new MemoryApiStore({
    now: () => new Date('2026-11-20T10:00:00.000Z'),
    newId: () => `10000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    runStore,
  });
  const executor = new TestExecutor(engineAuthz);
  executor.sessions.set('op', { userId: USER_OP, orgId: ORG_A, role: 'operator' });
  // A role that exists but grants no read permission.
  executor.sessions.set('noperm', { userId: USER_VIEWER, orgId: ORG_A, role: 'nobody' });
  executor.sessions.set('other', { userId: USER_B, orgId: ORG_B, role: 'owner' });
  executor.memberships.set(USER_OP, [
    { membershipId: MEMBERSHIP_A, orgId: ORG_A, orgName: 'Org A', role: 'operator' },
    { membershipId: MEMBERSHIP_B, orgId: ORG_B, orgName: 'Org B', role: 'viewer' },
  ]);
  executor.profiles.set(USER_OP, { name: 'Op', email: 'op@example.com' });
  const server = buildApiServer({
    executor,
    store,
    runStoreFor: () => runStore,
    publicOrigin: 'http://engine.test',
    newRequestId: () => `20000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    pollMs: 1,
    sleep: async () => {},
  });
  store.seedRun(ORG_A, run(RUN, state));
  return { ...server, store, executor };
}

function run(id: string, state: RunState): Run {
  return {
    id,
    projectId: PROJECT,
    specId: SPEC,
    planId: null,
    state,
    demo: false,
    faultInjection: null,
    repairAttempts: 0,
    createdAt: '2026-11-20T09:00:00.000Z',
    updatedAt: '2026-11-20T09:00:00.000Z',
  } as Run;
}

const entry = {
  runId: RUN,
  seq: 0,
  kind: 'state_change',
  sha256: SHA,
  prevSha256: null,
  at: '2026-11-20T09:00:00.000Z',
  summary: `DEFINED to PLANNED, ${PLANTED_TOKEN}`,
} as EvidenceEntry;
const patch: Patch = {
  baseCommit: COMMIT,
  diff: '+ const password=hunter2hunter2;\n',
  files: ['apps/support-desk/src/kb/a.ts'],
  sha256: SHA,
};
const gate = (gate: string) => ({
  gate,
  status: 'passed' as const,
  durationMs: 1,
  findings: [],
});

function get(s: ReturnType<typeof setup>, url: string, headers: Record<string, string>) {
  return s.app.inject({ method: 'GET', url, headers });
}

const GET_ROUTES: { name: string; url: (run: string) => string; permission: string }[] = [
  { name: 'getOverview', url: () => '/v1/overview', permission: 'overview.read' },
  { name: 'listEvidence', url: (r) => `/v1/runs/${r}/evidence`, permission: 'evidence.read' },
  { name: 'getPatch', url: (r) => `/v1/runs/${r}/patches/0`, permission: 'evidence.read' },
  {
    name: 'listVerificationReports',
    url: (r) => `/v1/runs/${r}/verification`,
    permission: 'verification.read',
  },
  { name: 'getDelivery', url: (r) => `/v1/runs/${r}/delivery`, permission: 'delivery.read' },
  { name: 'listAgents', url: () => '/v1/agents', permission: 'agents.read' },
];

describe('run screen routes (P3-05)', () => {
  it('registers each route with the permission C4 declares', () => {
    const { routes } = setup();
    for (const r of GET_ROUTES) {
      const def = ROUTES[r.name as keyof typeof ROUTES];
      expect(def.permission).toBe(r.permission);
      expect(routes).toContainEqual({
        method: 'GET',
        url: def.path,
        permission: def.permission,
      });
    }
  });

  describe.each(GET_ROUTES)('$name', ({ url, name }) => {
    it('answers 401 without a session', async () => {
      const s = setup();
      const res = await s.app.inject({ method: 'GET', url: url(RUN) });
      expect(res.statusCode).toBe(401);
      expect(res.json()).toMatchObject({ code: 'unauthenticated' });
    });

    it('answers 403 for a role without the permission, and audits the denial', async () => {
      const s = setup();
      const res = await get(s, url(RUN), NO_READ);
      expect(res.statusCode).toBe(403);
      expect(s.executor.audit).toContainEqual(
        expect.objectContaining({ action: name, outcome: 'denied', orgId: ORG_A }),
      );
    });

    it('rejects an org id supplied by the client', async () => {
      const s = setup();
      const res = await get(s, `${url(RUN)}?orgId=${ORG_B}`, OP);
      expect(res.statusCode).toBe(400);
    });
  });

  describe.each(GET_ROUTES.filter((r) => r.url(RUN).includes(RUN)))('$name by run', ({ url }) => {
    it('answers 404 for a run of another org, same as an unknown run', async () => {
      const s = setup();
      const foreign = await get(s, url(RUN), OTHER_ORG);
      const unknown = await get(s, url(MISSING), OTHER_ORG);
      const malformed = await get(s, url('not-a-uuid'), OP);
      expect(foreign.statusCode).toBe(404);
      expect(unknown.statusCode).toBe(404);
      expect(malformed.statusCode).toBe(404);
      expect({ ...foreign.json(), requestId: '' }).toEqual({ ...unknown.json(), requestId: '' });
    });
  });

  describe('listEvidence', () => {
    it('returns the chain, paginated, with secrets redacted from summaries', async () => {
      const s = setup();
      s.store.seedEvidence(RUN, [entry, { ...entry, seq: 1, prevSha256: SHA, summary: 'second' }]);
      const res = await get(s, `/v1/runs/${RUN}/evidence?limit=1`, OP);
      expect(res.statusCode).toBe(200);
      const body = res.json() as { items: EvidenceEntry[]; nextCursor: string | null };
      expect(body.items).toHaveLength(1);
      expect(body.nextCursor).toBe('1');
      expect(body.items[0]?.summary).not.toContain(PLANTED_VALUE);
      const next = await get(s, `/v1/runs/${RUN}/evidence?limit=1&cursor=1`, OP);
      expect((next.json() as { items: EvidenceEntry[] }).items[0]?.seq).toBe(1);
    });
  });

  describe('getPatch', () => {
    it('returns the stored patch and its sha256 with the diff redacted', async () => {
      const s = setup();
      s.store.seedPatch(RUN, 0, patch);
      const res = await get(s, `/v1/runs/${RUN}/patches/0`, OP);
      expect(res.statusCode).toBe(200);
      const body = res.json() as { runId: string; attempt: number; patch: Patch };
      expect(body).toMatchObject({ runId: RUN, attempt: 0 });
      expect(body.patch.sha256).toBe(SHA);
      expect(body.patch.diff).not.toContain('hunter2hunter2');
      expect(body.patch.files).toEqual(patch.files);
    });

    it('answers 404 for an attempt that has no patch or is out of range', async () => {
      const s = setup();
      s.store.seedPatch(RUN, 0, patch);
      expect((await get(s, `/v1/runs/${RUN}/patches/1`, OP)).statusCode).toBe(404);
      expect((await get(s, `/v1/runs/${RUN}/patches/4`, OP)).statusCode).toBe(404);
      expect((await get(s, `/v1/runs/${RUN}/patches/-1`, OP)).statusCode).toBe(404);
    });
  });

  describe('listVerificationReports', () => {
    it('returns the stored reports, and an empty list before verification', async () => {
      const s = setup();
      expect((await get(s, `/v1/runs/${RUN}/verification`, OP)).json()).toEqual([]);
      const report = {
        schemaVersion: 1,
        app: 'support-desk',
        commit: COMMIT,
        harnessSha256: SHA,
        policySha256: SHA,
        resultHash: SHA,
        startedAt: '2026-11-20T09:00:00.000Z',
        finishedAt: '2026-11-20T09:01:00.000Z',
        overall: 'failed',
        gates: [],
        faultInjection: null,
      } as unknown as VerificationReport;
      s.store.seedReports(RUN, [report]);
      const res = await get(s, `/v1/runs/${RUN}/verification`, OP);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual([report]);
      void gate;
    });
  });

  describe('getDelivery', () => {
    it('returns null before delivery starts, and the delivery afterwards', async () => {
      const s = setup('AWAITING_APPROVAL');
      const before = await get(s, `/v1/runs/${RUN}/delivery`, OP);
      expect(before.statusCode).toBe(200);
      expect(before.json()).toBeNull();
      const delivery = {
        runId: RUN,
        branch: `lathe/support-desk/${RUN}`,
        prNumber: 7,
        prUrl: 'https://github.com/example/repo/pull/7',
        draft: true,
        checks: 'pending',
        updatedAt: '2026-11-20T09:30:00.000Z',
      } as Delivery;
      s.store.seedDelivery(RUN, delivery);
      expect((await get(s, `/v1/runs/${RUN}/delivery`, OP)).json()).toEqual(delivery);
    });
  });

  describe('getOverview', () => {
    it('returns real counts for the active org only', async () => {
      const s = setup('BUILDING');
      s.store.seedRun(ORG_B, run(MISSING, 'BUILDING'));
      const res = await get(s, '/v1/overview', OP);
      expect(res.statusCode).toBe(200);
      const body = res.json() as {
        runningRuns: number;
        pendingApprovals: number;
        activeProjects: number;
        verification: { passed: number; failed: number };
        recentRuns: { id: string }[];
      };
      expect(body).toMatchObject({
        activeProjects: 0,
        runningRuns: 1,
        pendingApprovals: 0,
        verification: { passed: 0, failed: 0 },
      });
      expect(body.recentRuns.map((r) => r.id)).toEqual([RUN]);
    });

    it('counts a run awaiting delivery approval as pending', async () => {
      const s = setup('AWAITING_APPROVAL');
      const res = await get(s, '/v1/overview', OP);
      expect(res.json()).toMatchObject({ runningRuns: 0, pendingApprovals: 1 });
    });
  });

  describe('listAgents', () => {
    it('returns an empty list when no profile is configured, and the profiles otherwise', async () => {
      const s = setup();
      expect((await get(s, '/v1/agents', OP)).json()).toEqual([]);
      const info = { profile: 'builder', description: 'Builds one task', configSha256: SHA };
      s.store.seedAgents([info as never]);
      expect((await get(s, '/v1/agents', OP)).json()).toEqual([info]);
    });
  });

  describe('getMe', () => {
    it('returns the user, memberships, active org and role permissions', async () => {
      const s = setup();
      const res = await get(s, '/v1/me', OP);
      expect(res.statusCode).toBe(200);
      const body = res.json() as {
        user: { id: string; email: string };
        memberships: unknown[];
        activeOrgId: string;
        permissions: string[];
      };
      expect(body.user).toMatchObject({ id: USER_OP, email: 'op@example.com' });
      expect(body.memberships).toHaveLength(2);
      expect(body.activeOrgId).toBe(ORG_A);
      expect(body.permissions).toEqual([...engineAuthz.permissionsOf('operator')]);
      expect(body.permissions).not.toContain('delivery.approve');
    });

    it('answers 401 without a session', async () => {
      const s = setup();
      expect((await s.app.inject({ method: 'GET', url: '/v1/me' })).statusCode).toBe(401);
    });

    it('does not list the memberships of another user', async () => {
      const s = setup();
      const body = (await get(s, '/v1/me', OTHER_ORG)).json() as {
        memberships: unknown[];
        activeOrgId: string | null;
        permissions: string[];
      };
      expect(body.memberships).toEqual([]);
      expect(body.activeOrgId).toBeNull();
      expect(body.permissions).toEqual([]);
    });
  });

  describe('setActiveOrg', () => {
    const post = (s: ReturnType<typeof setup>, payload: object, headers = OP) =>
      s.app.inject({ method: 'POST', url: '/v1/session/active-org', headers, payload });

    it('switches to one of the caller memberships and returns the new Me', async () => {
      const s = setup();
      const res = await post(s, { membershipId: MEMBERSHIP_B });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({
        activeOrgId: ORG_B,
        permissions: [...engineAuthz.permissionsOf('viewer')],
      });
      expect(s.executor.audit).toContainEqual(
        expect.objectContaining({ action: 'setActiveOrg', outcome: 'success' }),
      );
    });

    it('answers 404 for a membership of another user or an unknown one', async () => {
      const s = setup();
      s.executor.memberships.set(USER_B, [
        { membershipId: MISSING, orgId: ORG_B, orgName: 'Org B', role: 'owner' },
      ]);
      expect((await post(s, { membershipId: MISSING })).statusCode).toBe(404);
      // A malformed id fails the strict C4 schema.
      expect((await post(s, { membershipId: 'not-a-uuid' })).statusCode).toBe(400);
    });

    it('answers 401 without a session and 400 for an org id in the body', async () => {
      const s = setup();
      const anon = await s.app.inject({
        method: 'POST',
        url: '/v1/session/active-org',
        payload: { membershipId: MEMBERSHIP_A },
      });
      expect(anon.statusCode).toBe(401);
      expect((await post(s, { membershipId: MEMBERSHIP_A, orgId: ORG_B })).statusCode).toBe(400);
    });

    it('refuses a cross-origin request', async () => {
      const s = setup();
      const res = await s.app.inject({
        method: 'POST',
        url: '/v1/session/active-org',
        headers: { ...OP, origin: 'http://evil.test' },
        payload: { membershipId: MEMBERSHIP_B },
      });
      expect(res.statusCode).toBe(403);
    });
  });
});
