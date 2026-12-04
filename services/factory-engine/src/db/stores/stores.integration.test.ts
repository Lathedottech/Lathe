import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { organizations, parseOrgId, withTenant, type OrgId } from '@lathe/application-foundation';
import { GATE_ORDER, type Patch } from '@lathe/shared-contracts';
import { hashContent } from '../../approvals/index.js';
import { sha256Hex } from '../../evidence/index.js';
import { PgTxRunStore, transitionRun } from '../../orchestrator/index.js';
import type { RouteContext } from '../../api/executor.js';
import type { PlanDraft } from '../../domain/plan.js';
import { approvals, runs } from '../schema.js';
import { createPool, expectPgError } from '../test-db.js';
import { PgEngineApiStore } from './pg-api-store.js';
import {
  PgApprovals,
  PgEvidenceLog,
  PgPatchStore,
  PgPlanStore,
  PgRunFaultSource,
  PgSpecSource,
} from './pipeline-stores.js';

let pool: pg.Pool;
let db: NodePgDatabase;
let userId: string;
const orgA = parseOrgId(randomUUID());
const orgB = parseOrgId(randomUUID());
const clock = { now: () => new Date('2026-02-01T00:00:00.000Z') };

function ctx(org: OrgId, tx: unknown = null): RouteContext {
  return { orgId: org, userId, role: 'owner', tx };
}

const spec: Record<string, unknown> = {
  title: 'Knowledge base',
  targetApp: 'support-desk',
  requirements: [{ id: 'R1', text: 'list articles' }],
  targetPaths: ['apps/support-desk/src/kb'],
  acceptanceChecks: [{ id: 'A1', requirement: 'R1', text: 'articles listed' }],
};
const planDraft: PlanDraft = {
  tasks: [
    {
      key: 'T1',
      title: 'kb list',
      paths: ['apps/support-desk/src/kb'],
      acceptanceChecks: ['articles listed'],
      dependsOn: [],
    },
  ],
};

/** Creates a project + approved spec + DEFINED run in `org`, returns the ids. */
async function seedRun(org: OrgId): Promise<{ projectId: string; specId: string; runId: string }> {
  const api = new PgEngineApiStore(db);
  const project = await withTenant(db, org, (tx) =>
    api.createProject(ctx(org, tx), {
      name: 'Desk',
      slug: `desk-${randomUUID().slice(0, 8)}`,
      targetApp: 'support-desk',
    }),
  );
  const submitted = await withTenant(db, org, (tx) =>
    api.submitSpec(ctx(org, tx), project.id, { title: 'KB', body: JSON.stringify(spec) }),
  );
  if (!submitted) throw new Error('no spec');
  await withTenant(db, org, (tx) =>
    tx.execute(sql`UPDATE specs SET status = 'approved' WHERE id = ${submitted.id}`),
  );
  const run = await withTenant(db, org, (tx) =>
    api.createRun(ctx(org, tx), project.id, {
      specId: submitted.id,
      demo: false,
      faultInjection: null,
    }),
  );
  if (!run) throw new Error('no run');
  return { projectId: project.id, specId: submitted.id, runId: run.id };
}

function patchFor(diff: string): Patch {
  return {
    baseCommit: 'a'.repeat(40),
    diff,
    files: ['apps/support-desk/src/kb/list.ts'],
    sha256: sha256Hex(diff),
  } as Patch;
}

beforeAll(async () => {
  pool = createPool('app', 5);
  db = drizzle({ client: pool });
  await withTenant(db, orgA, (tx) =>
    tx.insert(organizations).values({ id: orgA, name: `stores A ${orgA.slice(0, 8)}` }),
  );
  await withTenant(db, orgB, (tx) =>
    tx.insert(organizations).values({ id: orgB, name: `stores B ${orgB.slice(0, 8)}` }),
  );
  const res = await pool.query<{ id: string }>(
    `INSERT INTO users (name, email) VALUES ('stores', $1) RETURNING id`,
    [`stores-${randomUUID()}@example.test`],
  );
  const created = res.rows[0];
  if (!created) throw new Error('no user');
  userId = created.id;
});

afterAll(async () => {
  await pool.end();
});

describe('PgEvidenceLog', () => {
  it('round-trips a hash chain that verifies', async () => {
    const { runId } = await seedRun(orgA);
    const log = new PgEvidenceLog(db, orgA, clock);
    await log.append(runId, 'plan_accepted', { attempts: 1 });
    await log.append(runId, 'verify_result', { overall: 'passed', bindingHash: 'x' });
    const entries = await log.list(runId);
    expect(entries.map((e) => e.seq)).toEqual([0, 1]);
    expect((await log.verify(runId)).ok).toBe(true);
  });

  it('is invisible from another org and append-only for the app role', async () => {
    const { runId } = await seedRun(orgA);
    await new PgEvidenceLog(db, orgA, clock).append(runId, 'plan_accepted', {});
    expect(await new PgEvidenceLog(db, orgB, clock).list(runId)).toEqual([]);
    const code = await expectPgError(() =>
      withTenant(db, orgA, (tx) =>
        tx.execute(sql`UPDATE evidence_entries SET kind = 'x' WHERE run_id = ${runId}`),
      ),
    );
    expect(code).toBe('42501');
    const del = await expectPgError(() =>
      withTenant(db, orgA, (tx) =>
        tx.execute(sql`DELETE FROM evidence_entries WHERE run_id = ${runId}`),
      ),
    );
    expect(del).toBe('42501');
  });
});

describe('PgPatchStore', () => {
  it('round-trips the latest version and rejects a wrong sha256', async () => {
    const { runId } = await seedRun(orgA);
    const store = new PgPatchStore(db, orgA);
    await store.save(runId, patchFor('diff one'));
    await store.save(runId, patchFor('diff two'));
    expect((await store.get(runId)).diff).toBe('diff two');
    await expect(
      store.save(runId, { ...patchFor('x'), sha256: 'b'.repeat(64) } as Patch),
    ).rejects.toThrow();
  });

  it('is invisible from another org and append-only', async () => {
    const { runId } = await seedRun(orgA);
    await new PgPatchStore(db, orgA).save(runId, patchFor('only A'));
    await expect(new PgPatchStore(db, orgB).get(runId)).rejects.toThrow();
    const code = await expectPgError(() =>
      withTenant(db, orgA, (tx) =>
        tx.execute(sql`UPDATE run_patches SET diff = 'x' WHERE run_id = ${runId}`),
      ),
    );
    expect(code).toBe('42501');
  });
});

describe('PgPlanStore', () => {
  it('round-trips the plan and sets runs.plan_id, refusing a second plan', async () => {
    const { runId } = await seedRun(orgA);
    const store = new PgPlanStore(db, orgA);
    const hash = hashContent(planDraft);
    await store.save(runId, planDraft, hash);
    expect(await store.get(runId)).toEqual(planDraft);
    await expect(store.save(runId, planDraft, hash)).rejects.toThrow();
  });

  it('is invisible from another org', async () => {
    const { runId } = await seedRun(orgA);
    await new PgPlanStore(db, orgA).save(runId, planDraft, hashContent(planDraft));
    await expect(new PgPlanStore(db, orgB).get(runId)).rejects.toThrow();
  });
});

describe('PgSpecSource and PgRunFaultSource', () => {
  it('read the spec document and the fault settings of a run', async () => {
    const { runId } = await seedRun(orgA);
    expect((await new PgSpecSource(db, orgA).get(runId)).targetApp).toBe('support-desk');
    expect(await new PgRunFaultSource(db, orgA).get(runId)).toEqual({
      demo: false,
      faultInjection: null,
      repairAttempts: 0,
    });
    await expect(new PgSpecSource(db, orgB).get(runId)).rejects.toThrow();
  });
});

describe('PgApprovals', () => {
  it('passes only for the approved content hash of the current plan', async () => {
    const { runId } = await seedRun(orgA);
    const hash = hashContent(planDraft);
    await new PgPlanStore(db, orgA).save(runId, planDraft, hash);
    const subject = `plan:${runId}`;
    const approvals2 = new PgApprovals(db, orgA);
    await approvals2.requestPending(subject, hash);
    expect(await approvals2.check(subject, planDraft)).toEqual({
      ok: false,
      reason: 'not_approved',
    });

    const [plan] = await withTenant(db, orgA, (tx) =>
      tx.select({ id: runs.planId }).from(runs).where(eq(runs.id, runId)),
    );
    const planId = plan?.id;
    if (!planId) throw new Error('run has no plan');
    await new PgEngineApiStore(db).recordApproval(ctx(orgA), {
      subjectType: 'plan',
      subjectId: planId,
      contentSha256: hash,
      decision: 'approved',
      approverId: userId,
    });
    expect((await approvals2.check(subject, planDraft)).ok).toBe(true);
    const stale = await approvals2.check(subject, { tasks: [] });
    expect(stale.ok).toBe(false);
  });
});

describe('PgTxRunStore (outer transaction)', () => {
  it('commits the transition and an audit row together', async () => {
    const { runId } = await seedRun(orgA);
    await withTenant(db, orgA, async (tx) => {
      const store = new PgTxRunStore(tx, orgA);
      await transitionRun(store, runId, 'CANCELLED', { reason: 'op' });
      await tx.insert(approvals).values({
        orgId: orgA,
        subjectType: 'delivery',
        subjectId: runId,
        contentSha256: 'c'.repeat(64),
        decision: 'rejected',
        approverId: userId,
      });
    });
    const [row] = await withTenant(db, orgA, (tx) =>
      tx.select({ state: runs.state }).from(runs).where(eq(runs.id, runId)),
    );
    expect(row?.state).toBe('CANCELLED');
    const audit = await withTenant(db, orgA, (tx) =>
      tx.select().from(approvals).where(eq(approvals.subjectId, runId)),
    );
    expect(audit).toHaveLength(1);
  });

  it('rolls the transition back when the same transaction later fails', async () => {
    const { runId } = await seedRun(orgA);
    await expect(
      withTenant(db, orgA, async (tx) => {
        const store = new PgTxRunStore(tx, orgA);
        await transitionRun(store, runId, 'CANCELLED', { reason: 'op' });
        // Force a failure in the same transaction: an illegal insert into an append-only run patch.
        await tx.execute(sql`INSERT INTO run_patches (org_id, run_id, version, base_commit, diff, files, sha256)
          VALUES (${orgA}, ${runId}, 1, 'nothex', 'd', ARRAY['f'], ${'a'.repeat(64)})`);
      }),
    ).rejects.toThrow();
    const [row] = await withTenant(db, orgA, (tx) =>
      tx.select({ state: runs.state }).from(runs).where(eq(runs.id, runId)),
    );
    expect(row?.state).toBe('DEFINED');
  });
});

describe('PgEngineApiStore', () => {
  it('round-trips projects, specs and runs, and hides them from another org', async () => {
    const api = new PgEngineApiStore(db);
    const { projectId, specId, runId } = await seedRun(orgA);
    const inA = (fn: (c: RouteContext) => Promise<unknown>) =>
      withTenant(db, orgA, (tx) => fn(ctx(orgA, tx)));
    const inB = (fn: (c: RouteContext) => Promise<unknown>) =>
      withTenant(db, orgB, (tx) => fn(ctx(orgB, tx)));
    expect(await inA((c) => api.getProject(c, projectId))).toMatchObject({ id: projectId });
    expect(await inA((c) => api.getSpec(c, specId))).toMatchObject({
      id: specId,
      submittedBy: userId,
    });
    expect(await inA((c) => api.getRunStartedBy(c, runId))).toBe(userId);
    expect(await inA((c) => api.listRuns(c, projectId, { limit: 10 }))).toMatchObject({
      nextCursor: null,
    });
    expect(await inB((c) => api.getProject(c, projectId))).toBeNull();
    expect(await inB((c) => api.getSpec(c, specId))).toBeNull();
    expect(await inB((c) => api.getRun(c, runId))).toBeNull();
    expect(await inB((c) => api.listRuns(c, projectId, { limit: 10 }))).toBeNull();
    expect(
      await inB((c) =>
        api.createRun(c, projectId, { specId: specId as never, demo: false, faultInjection: null }),
      ),
    ).toBeNull();
  });

  it('lists run events after a transition, with no transaction on the context', async () => {
    const api = new PgEngineApiStore(db);
    const { runId } = await seedRun(orgA);
    await new (await import('../../orchestrator/index.js')).PgRunStore(db, orgA).transition(
      runId,
      (current) => ({
        next: { ...current, state: 'CANCELLED' },
      }),
    );
    const events = await api.listRunEvents(ctx(orgA), runId, -1, 10);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'state_changed', from: 'DEFINED', to: 'CANCELLED' });
    expect(await api.listRunEvents(ctx(orgB), runId, -1, 10)).toEqual([]);
  });

  it('refuses to change who started the run or submitted the spec', async () => {
    const { runId, specId } = await seedRun(orgA);
    expect(
      await expectPgError(() =>
        withTenant(db, orgA, (tx) =>
          tx.execute(sql`UPDATE runs SET started_by = NULL WHERE id = ${runId}`),
        ),
      ),
    ).toBe('23514');
    expect(
      await expectPgError(() =>
        withTenant(db, orgA, (tx) =>
          tx.execute(sql`UPDATE specs SET submitted_by = NULL WHERE id = ${specId}`),
        ),
      ),
    ).toBe('23514');
  });
});

describe('PgApprovals (delivery)', () => {
  it('accepts a delivery approval bound to the binding hash and refuses a different hash', async () => {
    const { runId } = await seedRun(orgA);
    const bindingHash = sha256Hex(`binding ${runId}`);
    const checker = new PgApprovals(db, orgA);
    await new PgEngineApiStore(db).recordApproval(ctx(orgA), {
      subjectType: 'delivery',
      subjectId: runId,
      contentSha256: bindingHash,
      decision: 'approved',
      approverId: userId,
    });
    // The pipeline passes the binding hash itself. It must not be hashed a second time.
    expect((await checker.check(`delivery:${runId}`, bindingHash)).ok).toBe(true);
    const other = await checker.check(`delivery:${runId}`, sha256Hex('another binding'));
    expect(other).toMatchObject({ ok: false, reason: 'stale' });
  });
});

describe('PgEngineApiStore read methods', () => {
  let api: PgEngineApiStore;
  beforeAll(() => {
    api = new PgEngineApiStore(db);
  });
  const read = <T>(org: OrgId, fn: (c: RouteContext) => Promise<T>): Promise<T> =>
    withTenant(db, org, (tx) => fn(ctx(org, tx)));

  async function appendReport(runId: string, org: OrgId, overall: 'passed' | 'failed') {
    const log = new PgEvidenceLog(db, org, clock);
    for (const [i, gate] of GATE_ORDER.entries()) {
      const failedGate = overall === 'failed' && i === 2;
      const notRun = overall === 'failed' && i > 2;
      await log.append(runId, 'verify_gate', {
        gate,
        status: failedGate ? 'failed' : notRun ? 'not_run' : 'passed',
        durationMs: notRun ? 0 : 5,
        summary: notRun ? '' : `${gate} ${failedGate ? 'failed' : 'ok'}`,
        findings: failedGate
          ? [{ ruleId: `harness/${gate}`, message: 'gate failed', severity: 'critical' }]
          : [],
        findingCount: failedGate ? 1 : 0,
        artifacts: [],
      });
    }
    await log.append(runId, 'verify_result', {
      overall,
      bindingHash: sha256Hex('binding'),
      resultHash: 'd'.repeat(64),
      commit: 'a'.repeat(40),
      patchSha256: sha256Hex('p'),
      harnessSha256: 'e'.repeat(64),
      policySha256: 'f'.repeat(64),
      faultInjection: null,
    });
  }

  it('lists the evidence chain with a fixed summary, pages it, and hides it from another org', async () => {
    const { runId } = await seedRun(orgA);
    const log = new PgEvidenceLog(db, orgA, clock);
    await log.append(runId, 'plan_accepted', { note: 'payload is never exposed' });
    await log.append(runId, 'build_completed', {});
    await log.append(runId, 'fault_injected', {});
    const first = await read(orgA, (c) => api.listEvidence(c, runId, { limit: 2 }));
    expect(first?.items.map((e) => [e.seq, e.kind])).toEqual([
      [0, 'agent_event'],
      [1, 'patch'],
    ]);
    expect(first?.items[0]).toMatchObject({ prevSha256: null, summary: 'plan accepted' });
    expect(first?.nextCursor).not.toBeNull();
    const second = await read(orgA, (c) =>
      api.listEvidence(c, runId, { limit: 2, cursor: first?.nextCursor ?? undefined }),
    );
    expect(second?.items.map((e) => e.kind)).toEqual(['fault_injection']);
    expect(second?.items[0]?.prevSha256).toBe(first?.items[1]?.sha256);
    expect(await read(orgB, (c) => api.listEvidence(c, runId, { limit: 2 }))).toBeNull();
  });

  it('returns the patch of an attempt and null for a missing attempt or another org', async () => {
    const { runId } = await seedRun(orgA);
    const store = new PgPatchStore(db, orgA);
    await store.save(runId, patchFor('build diff'));
    await store.save(runId, patchFor('repair diff'));
    expect((await read(orgA, (c) => api.getPatch(c, runId, 0)))?.diff).toBe('build diff');
    expect((await read(orgA, (c) => api.getPatch(c, runId, 1)))?.diff).toBe('repair diff');
    expect(await read(orgA, (c) => api.getPatch(c, runId, 2))).toBeNull();
    expect(await read(orgB, (c) => api.getPatch(c, runId, 0))).toBeNull();
  });

  it('rebuilds verification reports from the evidence, oldest first', async () => {
    const { runId } = await seedRun(orgA);
    expect(await read(orgA, (c) => api.listVerificationReports(c, runId))).toEqual([]);
    await appendReport(runId, orgA, 'failed');
    await appendReport(runId, orgA, 'passed');
    const reports = await read(orgA, (c) => api.listVerificationReports(c, runId));
    expect(reports?.map((r) => r.overall)).toEqual(['failed', 'passed']);
    expect(reports?.[0]).toMatchObject({ app: 'support-desk', commit: 'a'.repeat(40) });
    expect(reports?.[0]?.gates.map((g) => g.gate)).toEqual([...GATE_ORDER]);
    expect(await read(orgB, (c) => api.listVerificationReports(c, runId))).toBeNull();
  });

  it('reads the delivery from the evidence: none, branch only, then the draft PR', async () => {
    const { runId } = await seedRun(orgA);
    const log = new PgEvidenceLog(db, orgA, clock);
    expect(await read(orgA, (c) => api.getDelivery(c, runId))).toEqual({ delivery: null });
    await log.append(runId, 'delivery_branch', { branch: `lathe/desk/${runId}` });
    expect((await read(orgA, (c) => api.getDelivery(c, runId)))?.delivery).toMatchObject({
      branch: `lathe/desk/${runId}`,
      prNumber: null,
      prUrl: null,
      draft: true,
    });
    await log.append(runId, 'delivery_pr', {
      prUrl: 'https://github.test/lathe/demo/pull/7',
      prNumber: 7,
      branch: `lathe/desk/${runId}`,
      draft: true,
      bindingHash: sha256Hex('binding'),
    });
    expect((await read(orgA, (c) => api.getDelivery(c, runId)))?.delivery).toMatchObject({
      prNumber: 7,
      prUrl: 'https://github.test/lathe/demo/pull/7',
    });
    expect(await read(orgB, (c) => api.getDelivery(c, runId))).toBeNull();
  });

  it('counts only the rows of its own org in the overview', async () => {
    const orgC = parseOrgId(randomUUID());
    await withTenant(db, orgC, (tx) =>
      tx.insert(organizations).values({ id: orgC, name: `stores C ${orgC.slice(0, 8)}` }),
    );
    const empty = await read(orgC, (c) => api.getOverview(c));
    expect(empty).toEqual({
      activeProjects: 0,
      runningRuns: 0,
      pendingApprovals: 0,
      verification: { passed: 0, failed: 0 },
      recentRuns: [],
    });
    const { runId } = await seedRun(orgC);
    await appendReport(runId, orgC, 'failed');
    await appendReport(runId, orgC, 'passed');
    await withTenant(db, orgC, (tx) =>
      tx.execute(sql`UPDATE runs SET state = 'PLANNED' WHERE id = ${runId}`),
    );
    await withTenant(db, orgC, (tx) =>
      tx.execute(sql`UPDATE runs SET state = 'BUILDING' WHERE id = ${runId}`),
    );
    await withTenant(db, orgC, (tx) =>
      tx.execute(sql`UPDATE runs SET state = 'VERIFYING' WHERE id = ${runId}`),
    );
    const overview = await read(orgC, (c) => api.getOverview(c));
    expect(overview).toMatchObject({
      activeProjects: 1,
      runningRuns: 1,
      pendingApprovals: 0,
      verification: { passed: 1, failed: 1 },
    });
    expect(overview.recentRuns.map((r) => r.id)).toEqual([runId]);
  });
});
