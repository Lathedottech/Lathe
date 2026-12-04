/**
 * End-to-end fake run (task P5-08). Real Postgres under the non-owner app role, the real
 * pipeline steps and the fake ACP agent (`LATHE_KIRO_MODE=fake`). Sandbox, verifier and
 * GitHub are test fakes: no Docker, no network. The fake verifier stands in for
 * `lathe-verify`; it is a test fixture of the Engine, never wired in `main`.
 */
import { randomUUID } from 'node:crypto';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { organizations, parseOrgId, withTenant } from '@lathe/application-foundation';
import {
  FAULT_LABEL,
  GATE_ORDER,
  Patch,
  VERIFY_REPORT_STDOUT_PREFIX,
  type GateResult,
  type SandboxHandle,
  type VerificationReport,
} from '@lathe/shared-contracts';
import { engineAuthz } from '../../src/api/authz.js';
import { TestExecutor } from '../../src/api/test-executor.js';
import { createEngine, type Engine, type EnginePorts } from '../../src/composition.js';
import { createPool } from '../../src/db/test-db.js';
import { PgEvidenceLog } from '../../src/db/stores/pipeline-stores.js';
import { sha256Hex } from '../../src/evidence/index.js';
import { createFakeKiroAdapter } from '../../src/main.js';
import { bindingHash, type DeliveryPort, type VerifierHandle } from '../../src/pipeline/index.js';

const BASE = 'c'.repeat(40);
const HARNESS = 'd'.repeat(64);
const POLICY = 'f'.repeat(64);
const FILE = 'apps/support-desk/src/kb/list.ts';
const FILTER = 'eq(articles.orgId, ctx.orgId),';
const DIFF = [
  `diff --git a/${FILE} b/${FILE}`,
  'new file mode 100644',
  'index 0000000..1111111',
  '--- /dev/null',
  `+++ b/${FILE}`,
  '@@ -0,0 +1,5 @@',
  '+export const q = db.select().from(articles).where(and(',
  `+  ${FILTER}`,
  '+  eq(articles.id, id),',
  '+));',
  '+export const y = 1;',
  '',
].join('\n');
const AGENT_PATCH = Patch.parse({
  baseCommit: BASE,
  diff: DIFF,
  files: [FILE],
  sha256: sha256Hex(DIFF),
});

const spec = {
  title: 'Knowledge base',
  targetApp: 'support-desk',
  requirements: [{ id: 'R1', text: 'Agents can list articles' }],
  targetPaths: ['apps/support-desk/src/kb'],
  acceptanceChecks: [{ id: 'A1', requirement: 'R1', text: 'list returns the articles' }],
};

let pool: pg.Pool;
let db: NodePgDatabase;
const orgId = parseOrgId(randomUUID());
let operator = '';
let approver = '';
let deliverer = '';
const OP = { authorization: 'Bearer op' };
const APPROVER = { authorization: 'Bearer approver' };
const DELIVERER = { authorization: 'Bearer deliverer' };

/** Fake sandboxes: the "agent" always writes AGENT_PATCH. Tracks live agent sandboxes. */
function fakePorts() {
  const live = new Set<string>();
  const verifierPatches: string[] = [];
  const prs: { branch: string; title: string; body: string }[] = [];
  let n = 0;
  const agentHandle = (spec: SandboxHandle['spec']): SandboxHandle => {
    const id = `lathe-sbx-fake${String(++n)}`;
    live.add(id);
    return {
      id,
      spec,
      collectPatch: () => Promise.resolve(AGENT_PATCH),
      destroy: () => {
        live.delete(id);
        return Promise.resolve();
      },
    };
  };
  const gate = (g: GateResult['gate'], failed: boolean): GateResult =>
    failed
      ? {
          gate: g,
          status: 'failed',
          durationMs: 3,
          summary: 'cross-tenant read',
          findings: [
            {
              ruleId: 'tenant/read',
              message: `org B read an org A row via ${FILE}`,
              severity: 'critical',
              path: FILE,
            },
          ],
          artifacts: [],
        }
      : { gate: g, status: 'passed', durationMs: 3, summary: 'ok', findings: [], artifacts: [] };
  const delivery: DeliveryPort = {
    createDeliveryBranch: ({ runId }) => Promise.resolve({ branch: `lathe/support-desk/${runId}` }),
    commitPatch: () => Promise.resolve({ commitSha: 'e'.repeat(40) }),
    openDraftPullRequest: (input) => {
      prs.push(input);
      return Promise.resolve({ number: 7, url: 'https://github.test/lathe/demo/pull/7' });
    },
  };
  const ports: EnginePorts = {
    adapter: createFakeKiroAdapter(),
    plannerSandboxes: {
      create: () => Promise.resolve(agentHandle({} as SandboxHandle['spec'])),
    },
    buildSandboxes: { create: (s) => Promise.resolve(agentHandle(s)) },
    verifierSandboxes: {
      liveAgentSandboxes: () => Promise.resolve([...live]),
      create: (s, ctx) => {
        verifierPatches.push(ctx.patch.sha256);
        // Stand-in for the tenant-isolation suite: the filter line must be present.
        const leak = !ctx.patch.diff.includes(FILTER);
        const reportFor = (argv: readonly string[]): VerificationReport =>
          ({
            schemaVersion: 1,
            app: 'support-desk',
            commit: BASE,
            harnessSha256: HARNESS,
            policySha256: POLICY,
            resultHash: sha256Hex(`${ctx.patch.sha256}:${String(leak)}`),
            startedAt: '2026-12-01T00:00:00.000Z',
            finishedAt: '2026-12-01T00:00:01.000Z',
            overall: leak ? 'failed' : 'passed',
            gates: GATE_ORDER.map((g, i) =>
              leak && i > GATE_ORDER.indexOf('tenant-isolation')
                ? {
                    gate: g,
                    status: 'not_run' as const,
                    durationMs: 0,
                    summary: 'skipped',
                    findings: [],
                    artifacts: [],
                  }
                : gate(g, leak && g === 'tenant-isolation'),
            ),
            // Mirrors the --fault flag the Engine passed, as lathe-verify does.
            faultInjection: argv.includes('--fault')
              ? { name: 'drop-tenant-filter', label: FAULT_LABEL }
              : null,
          }) as VerificationReport;
        let report: VerificationReport | null = null;
        const handle: VerifierHandle = {
          id: `verifier-${String(++n)}`,
          spec: s,
          collectPatch: () => Promise.reject(new Error('not for a verifier')),
          destroy: () => Promise.resolve(),
          startEphemeralPostgres: () => Promise.resolve(),
          killAll: () => Promise.resolve(),
          harnessSha256: () => Promise.resolve(HARNESS),
          policySha256: () => Promise.resolve(POLICY),
          exec: (argv) => {
            report = reportFor(argv);
            return Promise.resolve({
              exitCode: leak ? 1 : 0,
              stdout: `${VERIFY_REPORT_STDOUT_PREFIX}${JSON.stringify(report)}\n`,
              stderr: '',
              timedOut: false,
            });
          },
          readFile: () => Promise.resolve(report === null ? null : JSON.stringify(report)),
        };
        return Promise.resolve(handle);
      },
    },
    delivery,
  };
  return { ports, live, verifierPatches, prs };
}

function makeEngine() {
  const fakes = fakePorts();
  const executor = new TestExecutor(engineAuthz);
  // The operator is an owner, so a refused self-approval is separation of duties, not a missing permission.
  executor.sessions.set('op', { userId: operator, orgId, role: 'owner' });
  executor.sessions.set('approver', { userId: approver, orgId, role: 'approver' });
  executor.sessions.set('deliverer', { userId: deliverer, orgId, role: 'approver' });
  const engine = createEngine(
    {
      db,
      executor,
      publicOrigin: 'http://engine.test',
      baseCommit: BASE,
      sandbox: {
        image: `lathe/sandbox@sha256:${'b'.repeat(64)}`,
        egressAllowlist: [],
      },
      timeouts: { planMs: 5_000, buildMs: 5_000, repairMs: 5_000, verifyMs: 5_000 },
      orgIds: [orgId],
    },
    fakes.ports,
  );
  return { engine, ...fakes };
}

async function call(
  engine: Engine,
  method: 'GET' | 'POST',
  url: string,
  headers: Record<string, string>,
  payload?: unknown,
) {
  const res = await engine.api.app.inject({
    method,
    url,
    headers,
    ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }),
  });
  return { status: res.statusCode, body: res.json() as Record<string, unknown> };
}

async function getRun(engine: Engine, runId: string) {
  return (await call(engine, 'GET', `/v1/runs/${runId}`, OP)).body as {
    state: string;
    planId: string | null;
    repairAttempts: number;
  };
}

/** Project and approved spec. The operator submits; the approver approves the spec. */
async function approvedSpec(engine: Engine): Promise<{ projectId: string; specId: string }> {
  const project = await call(engine, 'POST', '/v1/projects', OP, {
    name: 'Support Desk',
    slug: `desk-${randomUUID().slice(0, 8)}`,
    targetApp: 'support-desk',
  });
  expect(project.status).toBe(201);
  const projectId = project.body['id'] as string;
  const submitted = await call(engine, 'POST', `/v1/projects/${projectId}/specs`, OP, {
    title: 'KB',
    body: JSON.stringify(spec),
  });
  expect(submitted.status).toBe(201);
  const specId = submitted.body['id'] as string;
  const decided = await call(engine, 'POST', `/v1/specs/${specId}/decision`, APPROVER, {
    decision: 'approved',
    contentSha256: submitted.body['contentSha256'],
  });
  expect(decided.status).toBe(201);
  await engine.idle();
  return { projectId, specId };
}

beforeAll(async () => {
  pool = createPool('app', 5);
  db = drizzle({ client: pool });
  await withTenant(db, orgId, (tx) =>
    tx.insert(organizations).values({ id: orgId, name: `e2e ${orgId.slice(0, 8)}` }),
  );
  const user = async (name: string) => {
    const res = await pool.query<{ id: string }>(
      `INSERT INTO users (name, email) VALUES ($1, $2) RETURNING id`,
      [name, `${name}-${randomUUID()}@example.test`],
    );
    const row = res.rows[0];
    if (!row) throw new Error('no user');
    return row.id;
  };
  operator = await user('operator');
  approver = await user('approver');
  deliverer = await user('deliverer');
});

afterAll(async () => {
  await pool.end();
});

describe('fake end-to-end run', () => {
  it('plan, build, injected fault caught, repair, fresh verify, second-person delivery', async () => {
    const { engine, live, verifierPatches, prs } = makeEngine();
    try {
      const { projectId, specId } = await approvedSpec(engine);
      const created = await call(engine, 'POST', `/v1/projects/${projectId}/runs`, OP, {
        specId,
        demo: true,
        faultInjection: 'drop-tenant-filter',
      });
      expect(created.status).toBe(201);
      const runId = created.body['id'] as string;
      await engine.idle();

      // The planner ran; the run waits for a human to approve the plan.
      const planned = await getRun(engine, runId);
      expect(planned.state).toBe('PLANNED');
      expect(planned.planId).not.toBeNull();
      expect(await engine.runPipeline(orgId, runId)).toMatchObject({
        status: 'waiting',
        for: 'plan',
      });
      const plan = await call(engine, 'GET', `/v1/plans/${String(planned.planId)}`, OP);
      // The spec's submitter may not approve its plan.
      const selfPlan = await call(
        engine,
        'POST',
        `/v1/plans/${String(planned.planId)}/decision`,
        OP,
        {
          decision: 'approved',
          contentSha256: plan.body['contentSha256'],
        },
      );
      expect(selfPlan.status).toBe(403);
      const approvedPlan = await call(
        engine,
        'POST',
        `/v1/plans/${String(planned.planId)}/decision`,
        APPROVER,
        { decision: 'approved', contentSha256: plan.body['contentSha256'] },
      );
      expect(approvedPlan.status).toBe(201);
      await engine.idle();

      // Build -> verify fails on tenant isolation (injected) -> repair -> fresh verify passes.
      const awaiting = await getRun(engine, runId);
      expect(awaiting.state).toBe('AWAITING_APPROVAL');
      expect(awaiting.repairAttempts).toBe(1);
      expect(live.size).toBe(0);
      expect(verifierPatches).toHaveLength(2);
      expect(verifierPatches[0]).not.toBe(AGENT_PATCH.sha256);
      expect(verifierPatches[1]).toBe(AGENT_PATCH.sha256);

      const evidence = new PgEvidenceLog(db, orgId, { now: () => new Date() });
      const entries = await evidence.list(runId);
      const kinds = entries.map((e) => e.kind);
      const injected = entries.find((e) => e.kind === 'fault_injected');
      expect(injected?.payload).toMatchObject({
        label: 'injected by Lathe',
        fault: 'drop-tenant-filter',
      });
      const results = entries
        .filter((e) => e.kind === 'verify_result')
        .map((e) => e.payload as Record<string, unknown>);
      expect(results.map((r) => r['overall'])).toEqual(['failed', 'passed']);
      expect(results[0]?.['faultInjection']).toMatchObject({ label: 'injected by Lathe' });
      const failedGate = entries.find(
        (e) => e.kind === 'verify_gate' && (e.payload as { status?: string }).status === 'failed',
      );
      expect(failedGate?.payload).toMatchObject({ gate: 'tenant-isolation' });
      expect(kinds.indexOf('fault_injected')).toBeLessThan(kinds.indexOf('verify_result'));
      const expectedBinding = bindingHash({
        commit: BASE,
        patchSha256: AGENT_PATCH.sha256,
        harnessSha256: HARNESS,
        policySha256: POLICY,
      });
      expect(results[1]?.['bindingHash']).toBe(expectedBinding);

      // Delivery: whoever started the run may not approve it; a second person does.
      expect(await engine.runPipeline(orgId, runId)).toMatchObject({
        status: 'waiting',
        for: 'delivery',
      });
      const selfDelivery = await call(engine, 'POST', `/v1/runs/${runId}/delivery/decision`, OP, {
        decision: 'approved',
        contentSha256: expectedBinding,
      });
      expect(selfDelivery.status).toBe(403);
      expect(prs).toHaveLength(0);
      const delivered = await call(
        engine,
        'POST',
        `/v1/runs/${runId}/delivery/decision`,
        DELIVERER,
        {
          decision: 'approved',
          contentSha256: expectedBinding,
        },
      );
      expect(delivered.status).toBe(201);
      expect(delivered.body).toMatchObject({
        contentSha256: expectedBinding,
        approverId: deliverer,
      });
      await engine.idle();
      expect((await getRun(engine, runId)).state).toBe('DELIVERED');
      expect(prs).toHaveLength(1);
      const final = await evidence.list(runId);
      expect(JSON.stringify(final.filter((e) => e.kind.startsWith('deliver')))).toContain(
        'https://github.test/lathe/demo/pull/7',
      );
      expect((await evidence.verify(runId)).ok).toBe(true);
    } finally {
      await engine.idle();
      await engine.close();
    }
  });

  it('refuses a fault on a non-demo run and creates no run', async () => {
    const { engine } = makeEngine();
    try {
      const { projectId, specId } = await approvedSpec(engine);
      const refused = await call(engine, 'POST', `/v1/projects/${projectId}/runs`, OP, {
        specId,
        demo: false,
        faultInjection: 'drop-tenant-filter',
      });
      expect(refused.status).toBe(400);
      const list = await call(engine, 'GET', `/v1/projects/${projectId}/runs`, OP);
      expect(list.body['items']).toEqual([]);
    } finally {
      await engine.idle();
      await engine.close();
    }
  });
});
