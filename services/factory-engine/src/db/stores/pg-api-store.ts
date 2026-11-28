import { and, asc, desc, eq, gt } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { ActionError, parseOrgId, withTenant, type TenantTx } from '@lathe/application-foundation';
import {
  Approval,
  Plan,
  PlanTask,
  Project,
  Run,
  RunEvent,
  RunState,
  Spec,
  type CreateProjectRequest,
  type CreateRunRequest,
  type SubmitSpecRequest,
} from '@lathe/shared-contracts';
import type { RouteContext } from '../../api/executor.js';
import type {
  EngineApiStore,
  NewApproval,
  PageQuery,
  PageResult,
  SpecRecord,
} from '../../api/store.js';
import { toSpec } from '../../api/store.js';
import { hashContent } from '../../approvals/index.js';
import {
  approvals,
  evidenceEntries,
  planTasks,
  plans,
  projects,
  runEvents,
  runs,
  specs,
} from '../schema.js';

const iso = (d: Date): string => d.toISOString();

const StateChanged = z.object({ from: RunState.nullable(), to: RunState });
const VerifyResult = z.object({ overall: z.string(), bindingHash: z.string() });

/**
 * Postgres `EngineApiStore`. Writes run in `ctx.tx` (the request transaction, so
 * they commit with the audit event). Without `ctx.tx` (the SSE reads) each call
 * opens its own `withTenant` transaction. RLS limits every query to the org of
 * the transaction, so a foreign id is indistinguishable from a missing one.
 */
export class PgEngineApiStore implements EngineApiStore {
  constructor(private readonly db: NodePgDatabase) {}

  private in<T>(ctx: RouteContext, fn: (tx: TenantTx) => Promise<T>): Promise<T> {
    if (ctx.tx !== null && ctx.tx !== undefined) return fn(ctx.tx as TenantTx);
    return withTenant(this.db, parseOrgId(ctx.orgId), fn);
  }

  listProjects(ctx: RouteContext, query: PageQuery): Promise<PageResult<Project>> {
    return this.in(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(projects)
        .orderBy(asc(projects.createdAt), asc(projects.id))
        .offset(start(query))
        .limit(query.limit + 1);
      return slice(rows.map(toProject), query);
    });
  }

  getProject(ctx: RouteContext, projectId: string): Promise<Project | null> {
    return this.in(ctx, async (tx) => {
      const [row] = await tx.select().from(projects).where(eq(projects.id, projectId));
      return row ? toProject(row) : null;
    });
  }

  createProject(ctx: RouteContext, request: CreateProjectRequest): Promise<Project> {
    return this.in(ctx, async (tx) => {
      const [dup] = await tx
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.slug, request.slug));
      if (dup) throw new ActionError('conflict', 'a project with this slug exists');
      const [row] = await tx
        .insert(projects)
        .values({
          orgId: parseOrgId(ctx.orgId),
          name: request.name,
          slug: request.slug,
          targetApp: request.targetApp,
        })
        .returning();
      if (!row) throw new Error('project insert returned no row');
      return toProject(row);
    });
  }

  listSpecs(
    ctx: RouteContext,
    projectId: string,
    query: PageQuery,
  ): Promise<PageResult<Spec> | null> {
    return this.in(ctx, async (tx) => {
      if (!(await projectExists(tx, projectId))) return null;
      const rows = await tx
        .select()
        .from(specs)
        .where(eq(specs.projectId, projectId))
        .orderBy(asc(specs.version), asc(specs.id))
        .offset(start(query))
        .limit(query.limit + 1);
      return slice(
        rows.map((r) => toSpec(toSpecRecord(r))),
        query,
      );
    });
  }

  submitSpec(
    ctx: RouteContext,
    projectId: string,
    request: SubmitSpecRequest,
  ): Promise<Spec | null> {
    return this.in(ctx, async (tx) => {
      if (!(await projectExists(tx, projectId))) return null;
      let version: number;
      if (request.supersedes !== undefined) {
        const [old] = await tx
          .select()
          .from(specs)
          .where(and(eq(specs.id, request.supersedes), eq(specs.projectId, projectId)));
        if (!old) return null;
        await tx.update(specs).set({ status: 'superseded' }).where(eq(specs.id, old.id));
        version = old.version + 1;
      } else {
        const [latest] = await tx
          .select({ version: specs.version })
          .from(specs)
          .where(eq(specs.projectId, projectId))
          .orderBy(desc(specs.version))
          .limit(1);
        version = (latest?.version ?? 0) + 1;
      }
      const [row] = await tx
        .insert(specs)
        .values({
          orgId: parseOrgId(ctx.orgId),
          projectId,
          version,
          title: request.title,
          body: request.body,
          contentSha256: hashContent(request.body),
          status: 'submitted',
          submittedBy: ctx.userId,
        })
        .returning();
      if (!row) throw new Error('spec insert returned no row');
      return toSpec(toSpecRecord(row));
    });
  }

  getSpec(ctx: RouteContext, specId: string): Promise<SpecRecord | null> {
    return this.in(ctx, async (tx) => {
      const [row] = await tx.select().from(specs).where(eq(specs.id, specId));
      return row ? toSpecRecord(row) : null;
    });
  }

  getPlan(ctx: RouteContext, planId: string): Promise<Plan | null> {
    return this.in(ctx, async (tx) => {
      const [row] = await tx.select().from(plans).where(eq(plans.id, planId));
      if (!row) return null;
      const tasks =
        row.planJson !== null
          ? z.object({ tasks: z.array(PlanTask) }).parse(row.planJson).tasks
          : (
              await tx
                .select()
                .from(planTasks)
                .where(eq(planTasks.planId, row.id))
                .orderBy(asc(planTasks.key))
            ).map((t) => PlanTask.parse(t));
      return Plan.parse({
        id: row.id,
        specId: row.specId,
        tasks,
        contentSha256: row.contentSha256,
        status: row.status,
        createdAt: iso(row.createdAt),
      });
    });
  }

  listRuns(
    ctx: RouteContext,
    projectId: string,
    query: PageQuery,
  ): Promise<PageResult<Run> | null> {
    return this.in(ctx, async (tx) => {
      if (!(await projectExists(tx, projectId))) return null;
      const rows = await tx
        .select()
        .from(runs)
        .where(eq(runs.projectId, projectId))
        .orderBy(asc(runs.createdAt), asc(runs.id))
        .offset(start(query))
        .limit(query.limit + 1);
      return slice(rows.map(toRun), query);
    });
  }

  createRun(ctx: RouteContext, projectId: string, request: CreateRunRequest): Promise<Run | null> {
    return this.in(ctx, async (tx) => {
      if (!(await projectExists(tx, projectId))) return null;
      const [spec] = await tx
        .select()
        .from(specs)
        .where(and(eq(specs.id, request.specId), eq(specs.projectId, projectId)));
      if (!spec) return null;
      if (spec.status !== 'approved') throw new ActionError('conflict', 'the spec is not approved');
      const [row] = await tx
        .insert(runs)
        .values({
          orgId: parseOrgId(ctx.orgId),
          projectId,
          specId: spec.id,
          state: 'DEFINED',
          demo: request.demo,
          faultInjection: request.faultInjection,
          startedBy: ctx.userId,
        })
        .returning();
      if (!row) throw new Error('run insert returned no row');
      return toRun(row);
    });
  }

  getRun(ctx: RouteContext, runId: string): Promise<Run | null> {
    return this.in(ctx, async (tx) => {
      const [row] = await tx.select().from(runs).where(eq(runs.id, runId));
      return row ? toRun(row) : null;
    });
  }

  getRunStartedBy(ctx: RouteContext, runId: string): Promise<string | null> {
    return this.in(ctx, async (tx) => {
      const [row] = await tx
        .select({ startedBy: runs.startedBy })
        .from(runs)
        .where(eq(runs.id, runId));
      return row?.startedBy ?? null;
    });
  }

  /** The binding hash of the latest passed verification in the run's evidence, if any. */
  getDeliveryContentHash(ctx: RouteContext, runId: string): Promise<string | null> {
    return this.in(ctx, async (tx) => {
      const [row] = await tx
        .select({ payload: evidenceEntries.payload })
        .from(evidenceEntries)
        .where(and(eq(evidenceEntries.runId, runId), eq(evidenceEntries.kind, 'verify_result')))
        .orderBy(desc(evidenceEntries.seq))
        .limit(1);
      const parsed = VerifyResult.safeParse(row?.payload);
      return parsed.success && parsed.data.overall === 'passed' ? parsed.data.bindingHash : null;
    });
  }

  recordApproval(ctx: RouteContext, approval: NewApproval): Promise<Approval> {
    return this.in(ctx, async (tx) => {
      const [row] = await tx
        .insert(approvals)
        .values({
          orgId: parseOrgId(ctx.orgId),
          subjectType: approval.subjectType,
          subjectId: approval.subjectId,
          contentSha256: approval.contentSha256,
          decision: approval.decision,
          approverId: approval.approverId,
        })
        .returning();
      if (!row) throw new Error('approval insert returned no row');
      if (approval.subjectType === 'spec' && approval.decision === 'approved') {
        await tx.update(specs).set({ status: 'approved' }).where(eq(specs.id, approval.subjectId));
      }
      if (approval.subjectType === 'plan') {
        await tx
          .update(plans)
          .set({ status: approval.decision === 'approved' ? 'approved' : 'rejected' })
          .where(eq(plans.id, approval.subjectId));
      }
      return Approval.parse({
        id: row.id,
        subjectType: row.subjectType,
        subjectId: row.subjectId,
        contentSha256: row.contentSha256,
        decision: row.decision,
        approverId: row.approverId,
        decidedAt: iso(row.decidedAt),
      });
    });
  }

  listRunEvents(
    ctx: RouteContext,
    runId: string,
    afterSeq: number,
    limit: number,
  ): Promise<readonly RunEvent[]> {
    return this.in(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(runEvents)
        .where(and(eq(runEvents.runId, runId), gt(runEvents.seq, afterSeq)))
        .orderBy(asc(runEvents.seq))
        .limit(limit);
      const events: RunEvent[] = [];
      for (const row of rows) {
        // Only transitions are stored in run_events; other event types come from other sources.
        if (row.type !== 'state_changed') continue;
        const payload = StateChanged.parse(row.payload);
        events.push(
          RunEvent.parse({
            type: 'state_changed',
            runId: row.runId,
            seq: row.seq,
            at: iso(row.at),
            from: payload.from,
            to: payload.to,
          }),
        );
      }
      return events;
    });
  }
}

async function projectExists(tx: TenantTx, projectId: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.id, projectId));
  return row !== undefined;
}

function start(q: PageQuery): number {
  return q.cursor === undefined ? 0 : Number(q.cursor);
}

/** Rows were fetched with one extra row, so slice can tell whether a next page exists. */
function slice<T>(rows: readonly T[], q: PageQuery): PageResult<T> {
  const items = rows.slice(0, q.limit);
  return { items, nextCursor: rows.length > q.limit ? String(start(q) + items.length) : null };
}

function toProject(row: typeof projects.$inferSelect): Project {
  return Project.parse({
    id: row.id,
    name: row.name,
    slug: row.slug,
    targetApp: row.targetApp,
    repository:
      row.repoOwner !== null && row.repoName !== null
        ? { owner: row.repoOwner, name: row.repoName }
        : null,
    createdAt: iso(row.createdAt),
  });
}

function toSpecRecord(row: typeof specs.$inferSelect): SpecRecord {
  return {
    ...Spec.parse({
      id: row.id,
      projectId: row.projectId,
      version: row.version,
      title: row.title,
      body: row.body,
      contentSha256: row.contentSha256,
      status: row.status,
      createdAt: iso(row.createdAt),
    }),
    submittedBy: row.submittedBy ?? '',
  };
}

function toRun(row: typeof runs.$inferSelect): Run {
  return Run.parse({
    id: row.id,
    projectId: row.projectId,
    specId: row.specId,
    planId: row.planId,
    state: row.state,
    demo: row.demo,
    faultInjection: row.faultInjection,
    repairAttempts: row.repairAttempts,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  });
}
