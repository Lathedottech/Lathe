import { and, desc, eq, max } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Patch } from '@lathe/shared-contracts';
import { withTenant, type OrgId, type TenantTx } from '@lathe/application-foundation';
import { PlanDraft } from '../../domain/plan.js';
import { parseSpec, type SpecDocument } from '../../domain/spec.js';
import { hashContent, type ApprovalCheck, type ApprovalRecord } from '../../approvals/index.js';
import {
  buildEntry,
  sha256Hex,
  verifyChain,
  type ChainVerification,
  type EvidenceClock,
  type EvidenceEntry,
  type EvidenceLog,
} from '../../evidence/index.js';
import type { PatchSource } from '../../pipeline/verify.js';
import type { PatchStore, PlanApprovalChecker, PlanSource } from '../../pipeline/build.js';
import type { FaultRun, RunFaultSource } from '../../pipeline/fault.js';
import type { PlanApprovalRequests, PlanStore, SpecSource } from '../../pipeline/plan.js';
import type { DeliveryApprovals } from '../../pipeline/deliver.js';
import {
  approvals,
  evidenceEntries,
  planTasks,
  plans,
  runPatches,
  runs,
  specs,
} from '../schema.js';
import { StoreConflictError, StoreNotFoundError } from './errors.js';

type Db = NodePgDatabase;

/** Locks the run row for the rest of the transaction. Not visible in another org: not found. */
async function lockRun(tx: TenantTx, runId: string) {
  const [run] = await tx.select().from(runs).where(eq(runs.id, runId)).for('update');
  if (!run) throw new StoreNotFoundError('Run not found');
  return run;
}

/** `EvidenceLog` on `evidence_entries`. The per-run chain is extended under the run row lock. */
export class PgEvidenceLog implements EvidenceLog {
  constructor(
    private readonly db: Db,
    private readonly orgId: OrgId,
    private readonly clock: EvidenceClock,
  ) {}

  append(runId: string, kind: string, payload: unknown): Promise<EvidenceEntry> {
    return withTenant(this.db, this.orgId, async (tx) => {
      await lockRun(tx, runId);
      const [last] = await tx
        .select()
        .from(evidenceEntries)
        .where(eq(evidenceEntries.runId, runId))
        .orderBy(desc(evidenceEntries.seq))
        .limit(1);
      const entry = buildEntry(
        last ? toEntry(last) : undefined,
        runId,
        kind,
        payload,
        this.clock.now().toISOString(),
      );
      await tx.insert(evidenceEntries).values({
        orgId: this.orgId,
        runId,
        seq: entry.seq,
        kind: entry.kind,
        payload: entry.payload,
        at: entry.at,
        prevHash: entry.prevHash,
        hash: entry.hash,
      });
      return entry;
    });
  }

  list(runId: string): Promise<readonly EvidenceEntry[]> {
    return withTenant(this.db, this.orgId, async (tx) => {
      const rows = await tx
        .select()
        .from(evidenceEntries)
        .where(eq(evidenceEntries.runId, runId))
        .orderBy(evidenceEntries.seq);
      return rows.map(toEntry);
    });
  }

  async verify(runId: string): Promise<ChainVerification> {
    return verifyChain(await this.list(runId));
  }
}

function toEntry(row: typeof evidenceEntries.$inferSelect): EvidenceEntry {
  return {
    runId: row.runId,
    seq: row.seq,
    kind: row.kind,
    payload: row.payload,
    at: row.at,
    prevHash: row.prevHash,
    hash: row.hash,
  };
}

/** `PatchStore` and `PatchSource` on `run_patches`. Every save is a new version; get returns the latest. */
export class PgPatchStore implements PatchStore, PatchSource {
  constructor(
    private readonly db: Db,
    private readonly orgId: OrgId,
  ) {}

  async save(runId: string, patch: Patch): Promise<void> {
    const parsed = Patch.parse(patch);
    if (sha256Hex(parsed.diff) !== parsed.sha256) {
      throw new StoreConflictError('Patch sha256 does not match its diff');
    }
    await withTenant(this.db, this.orgId, async (tx) => {
      await lockRun(tx, runId);
      const [last] = await tx
        .select({ version: max(runPatches.version) })
        .from(runPatches)
        .where(eq(runPatches.runId, runId));
      await tx.insert(runPatches).values({
        orgId: this.orgId,
        runId,
        version: (last?.version ?? 0) + 1,
        baseCommit: parsed.baseCommit,
        diff: parsed.diff,
        files: [...parsed.files],
        sha256: parsed.sha256,
      });
    });
  }

  get(runId: string): Promise<Patch> {
    return withTenant(this.db, this.orgId, async (tx) => {
      const [row] = await tx
        .select()
        .from(runPatches)
        .where(eq(runPatches.runId, runId))
        .orderBy(desc(runPatches.version))
        .limit(1);
      if (!row) throw new StoreNotFoundError('No patch stored for the run');
      return Patch.parse({
        baseCommit: row.baseCommit,
        diff: row.diff,
        files: row.files,
        sha256: row.sha256,
      });
    });
  }
}

/** `PlanStore` and `PlanSource` on `plans`, `plan_tasks` and `runs.plan_id`. One plan per run. */
export class PgPlanStore implements PlanStore, PlanSource {
  constructor(
    private readonly db: Db,
    private readonly orgId: OrgId,
  ) {}

  async save(runId: string, plan: PlanDraft, planHash: string): Promise<void> {
    const draft = PlanDraft.parse(plan);
    if (hashContent(draft) !== planHash) {
      throw new StoreConflictError('Plan hash does not match the plan');
    }
    await withTenant(this.db, this.orgId, async (tx) => {
      const run = await lockRun(tx, runId);
      if (run.planId !== null) throw new StoreConflictError('The run already has a plan');
      const [row] = await tx
        .insert(plans)
        .values({
          orgId: this.orgId,
          specId: run.specId,
          contentSha256: planHash,
          status: 'proposed',
          planJson: draft,
        })
        .returning({ id: plans.id });
      if (!row) throw new Error('plan insert returned no row');
      await tx.insert(planTasks).values(
        draft.tasks.map((t) => ({
          orgId: this.orgId,
          planId: row.id,
          key: t.key,
          title: t.title,
          paths: [...t.paths],
          acceptanceChecks: [...t.acceptanceChecks],
          dependsOn: [...t.dependsOn],
        })),
      );
      await tx
        .update(runs)
        .set({ planId: row.id, updatedAt: new Date() })
        .where(eq(runs.id, runId));
    });
  }

  get(runId: string): Promise<PlanDraft> {
    return withTenant(this.db, this.orgId, async (tx) => {
      const [run] = await tx.select().from(runs).where(eq(runs.id, runId));
      if (!run?.planId) throw new StoreNotFoundError('The run has no plan');
      const [plan] = await tx.select().from(plans).where(eq(plans.id, run.planId));
      if (!plan) throw new StoreNotFoundError('Plan not found');
      const draft = PlanDraft.parse(plan.planJson);
      // The stored JSON must still be the content that was hashed and approved.
      if (hashContent(draft) !== plan.contentSha256) {
        throw new StoreConflictError('Stored plan does not match its hash');
      }
      return draft;
    });
  }
}

/** `RunFaultSource` on `runs.demo`, `runs.fault_injection` and `runs.repair_attempts`. */
export class PgRunFaultSource implements RunFaultSource {
  constructor(
    private readonly db: Db,
    private readonly orgId: OrgId,
  ) {}

  get(runId: string): Promise<FaultRun> {
    return withTenant(this.db, this.orgId, async (tx) => {
      const [run] = await tx.select().from(runs).where(eq(runs.id, runId));
      if (!run) throw new StoreNotFoundError('Run not found');
      return {
        demo: run.demo,
        faultInjection: run.faultInjection,
        repairAttempts: run.repairAttempts,
      };
    });
  }
}

/**
 * `SpecSource` on `specs.body`. The body of a spec the pipeline runs holds the
 * structured `SpecDocument` as JSON; anything else is refused.
 */
export class PgSpecSource implements SpecSource {
  constructor(
    private readonly db: Db,
    private readonly orgId: OrgId,
  ) {}

  get(runId: string): Promise<SpecDocument> {
    return withTenant(this.db, this.orgId, async (tx) => {
      const run = (await tx.select().from(runs).where(eq(runs.id, runId)))[0];
      if (!run) throw new StoreNotFoundError('Run not found');
      const [spec] = await tx.select().from(specs).where(eq(specs.id, run.specId));
      if (!spec) throw new StoreNotFoundError('Spec not found');
      let json: unknown;
      try {
        json = JSON.parse(spec.body);
      } catch (cause) {
        throw new StoreConflictError('Spec body is not a JSON SpecDocument', { cause });
      }
      const parsed = parseSpec(json);
      if (!parsed.ok) throw new StoreConflictError('Spec body is not a valid SpecDocument');
      return parsed.value;
    });
  }
}

const SUBJECT = /^(plan|delivery):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

/**
 * Pipeline approvals on the `approvals` table, which the API writes. Pipeline
 * subjects are `plan:<runId>` and `delivery:<runId>`. A plan approval is stored
 * on the plan's id (`runs.plan_id`), a delivery approval on the run id, exactly
 * as the API records them. The latest decision wins; a rejection is not approved.
 */
export class PgApprovals implements PlanApprovalChecker, DeliveryApprovals, PlanApprovalRequests {
  constructor(
    private readonly db: Db,
    private readonly orgId: OrgId,
  ) {}

  check(subject: string, currentContent: unknown): Promise<ApprovalCheck> {
    return withTenant(this.db, this.orgId, async (tx) => {
      const target = await resolve(tx, subject);
      if (!target) return { ok: false, reason: 'not_approved' };
      // A delivery approval stores the verification binding hash itself (a sha256 the API
      // shows the approver). Hashing it again would never match what the approver signed.
      const hash =
        target.type === 'delivery' && typeof currentContent === 'string'
          ? currentContent
          : hashContent(currentContent);
      const [latest] = await tx
        .select()
        .from(approvals)
        .where(and(eq(approvals.subjectType, target.type), eq(approvals.subjectId, target.id)))
        .orderBy(desc(approvals.decidedAt), desc(approvals.id))
        .limit(1);
      if (!latest || latest.decision !== 'approved') return { ok: false, reason: 'not_approved' };
      if (latest.contentSha256 !== hash) {
        return { ok: false, reason: 'stale', approvedHash: latest.contentSha256 };
      }
      const record: ApprovalRecord = {
        subject,
        approver: latest.approverId,
        contentHash: latest.contentSha256,
        approvedAt: latest.decidedAt.toISOString(),
      };
      return { ok: true, approval: record };
    });
  }

  /**
   * A plan is pending when it is stored as `proposed` with this hash. The row is
   * written by `PgPlanStore.save`; this only confirms it, so a pending approval
   * can never refer to content the Engine does not hold.
   */
  requestPending(subject: string, contentHash: string): Promise<void> {
    return withTenant(this.db, this.orgId, async (tx) => {
      const target = await resolve(tx, subject);
      if (target?.type !== 'plan') throw new StoreNotFoundError('No plan to approve');
      const [plan] = await tx.select().from(plans).where(eq(plans.id, target.id));
      if (!plan || plan.contentSha256 !== contentHash || plan.status !== 'proposed') {
        throw new StoreConflictError('Plan is not pending approval with this hash');
      }
    });
  }
}

async function resolve(
  tx: TenantTx,
  subject: string,
): Promise<{ type: 'plan' | 'delivery'; id: string } | null> {
  const match = SUBJECT.exec(subject);
  const type = match?.[1];
  const runId = match?.[2];
  if ((type !== 'plan' && type !== 'delivery') || !runId) return null;
  const [run] = await tx.select().from(runs).where(eq(runs.id, runId));
  if (!run) return null;
  if (type === 'delivery') return { type, id: run.id };
  return run.planId ? { type, id: run.planId } : null;
}
