import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { parseOrgId, type OrgId, type TenantTx } from '@lathe/application-foundation';
import type { KiroAdapter } from '@lathe/shared-contracts';
import { buildApiServer, type ApiServer, type Executor } from './api/index.js';
import { PgEngineApiStore } from './db/stores/pg-api-store.js';
import {
  PgApprovals,
  PgEvidenceLog,
  PgPatchStore,
  PgPlanStore,
  PgRunFaultSource,
  PgSpecSource,
} from './db/stores/pipeline-stores.js';
import { PgRunStore, PgTxRunStore, transitionRun, type RunSnapshot } from './orchestrator/index.js';
import { issueEngineCapability } from './orchestrator/capability.js';
import {
  createFaultInjector,
  deliveryApprovalSubject,
  planApprovalSubject,
  runBuildStep,
  runDeliverStep,
  runPlanStep,
  runRepairStep,
  runVerifyStep,
  type BuildSandboxConfig,
  type BuildSandboxProvider,
  type BuildStepDeps,
  type DeliverStepDeps,
  type DeliveryPort,
  type PlanStepDeps,
  type PlannerSandboxProvider,
  type RepairStepDeps,
  type VerifierSandboxProvider,
  type VerifyStepDeps,
} from './pipeline/index.js';

/** What the driver needs from the outside world, with no secrets in it. */
export interface EngineConfig {
  /** Pool of the non-owner app role. */
  readonly db: NodePgDatabase;
  /** The production executor is the foundation's `defineAction`. Tests pass a fixture. */
  readonly executor: Executor;
  /** Origin browsers see (`LATHE_ENGINE_PUBLIC_ORIGIN`). */
  readonly publicOrigin: string;
  /** Trusted base commit of the repository (40 hex characters). */
  readonly baseCommit: string;
  /** Sandbox image pinned by digest and the Kiro egress hosts. `allowCommands` is fixed to false. */
  readonly sandbox: { readonly image: string; readonly egressAllowlist: readonly string[] };
  readonly timeouts: {
    readonly planMs: number;
    readonly buildMs: number;
    readonly repairMs: number;
    readonly verifyMs: number;
  };
  /**
   * Organizations whose runs the driver resumes at startup. The app role cannot list
   * organizations (RLS), so the operator names them. Orgs seen by the API are added.
   */
  readonly orgIds: readonly string[];
  readonly apiPollMs?: number;
}

/** Everything that reaches outside the Engine. `main.ts` builds these from `integrations/*`. */
export interface EnginePorts {
  readonly adapter: KiroAdapter;
  readonly plannerSandboxes: PlannerSandboxProvider;
  readonly buildSandboxes: BuildSandboxProvider;
  readonly verifierSandboxes: VerifierSandboxProvider;
  readonly delivery: DeliveryPort;
}

export interface EngineOverrides {
  readonly now?: () => Date;
  readonly newRequestId?: () => string;
  readonly log?: (event: {
    level: 'info' | 'error';
    msg: string;
    runId?: string;
    code?: string;
  }) => void;
}

/** Outcome of one drive of a run. `waiting` means a human decision is needed. */
export type DriveResult =
  | {
      readonly status: 'waiting';
      readonly state: RunSnapshot['state'];
      readonly for: 'plan' | 'delivery';
    }
  | { readonly status: 'terminal'; readonly state: RunSnapshot['state'] }
  | { readonly status: 'stalled'; readonly state: RunSnapshot['state']; readonly reason: string }
  | { readonly status: 'gone' };

export interface Engine {
  readonly api: ApiServer;
  /** plan -> wait -> build -> verify -> (repair <-> verify, max 3) -> wait -> deliver. */
  runPipeline(orgId: string, runId: string): Promise<DriveResult>;
  /** Drives every non-terminal run of one org. */
  driveOrg(orgId: string): Promise<readonly DriveResult[]>;
  /** Drives every known org (startup resume and polling). */
  resume(): Promise<void>;
  /** Resolves when all drives started by the API have finished. */
  idle(): Promise<void>;
  close(): Promise<void>;
}

const MAX_STEPS = 24;
const KICK_DELAY_MS = 25;

/** The Postgres API store that wakes the driver after a run or an approval is written. */
class DrivingApiStore extends PgEngineApiStore {
  constructor(
    db: NodePgDatabase,
    private readonly onWrite: (orgId: string) => void,
  ) {
    super(db);
  }
  override async createRun(...args: Parameters<PgEngineApiStore['createRun']>) {
    const value = await super.createRun(...args);
    this.onWrite(args[0].orgId);
    return value;
  }
  override async recordApproval(...args: Parameters<PgEngineApiStore['recordApproval']>) {
    const value = await super.recordApproval(...args);
    this.onWrite(args[0].orgId);
    return value;
  }
}

interface OrgGraph {
  readonly runStore: PgRunStore;
  readonly plan: PlanStepDeps;
  readonly build: BuildStepDeps;
  readonly verify: VerifyStepDeps;
  readonly repair: RepairStepDeps;
  readonly deliver: DeliverStepDeps;
  readonly approvals: PgApprovals;
  readonly plans: PgPlanStore;
  readonly evidence: PgEvidenceLog;
}

export function createEngine(
  config: EngineConfig,
  ports: EnginePorts,
  overrides: EngineOverrides = {},
): Engine {
  const now = overrides.now ?? (() => new Date());
  const log = overrides.log ?? (() => undefined);
  const capability = issueEngineCapability();
  const sandboxConfig: BuildSandboxConfig = {
    image: config.sandbox.image,
    egressAllowlist: config.sandbox.egressAllowlist,
    allowCommands: false,
  };
  const baseCommit = config.baseCommit as BuildStepDeps['baseCommit'];
  const orgs = new Set<string>(config.orgIds.map((o) => parseOrgId(o)));
  const graphs = new Map<string, OrgGraph>();

  function graphFor(orgId: OrgId): OrgGraph {
    const cached = graphs.get(orgId);
    if (cached) return cached;
    const db = config.db;
    const clock = { now };
    const runStore = new PgRunStore(db, orgId);
    const evidence = new PgEvidenceLog(db, orgId, clock);
    const specs = new PgSpecSource(db, orgId);
    const plans = new PgPlanStore(db, orgId);
    const patches = new PgPatchStore(db, orgId);
    const approvals = new PgApprovals(db, orgId);
    const faults = new PgRunFaultSource(db, orgId);
    const common = { runs: runStore, evidence, specs, capability };
    const graph: OrgGraph = {
      runStore,
      approvals,
      plans,
      evidence,
      plan: {
        ...common,
        plans,
        approvals,
        adapter: ports.adapter,
        sandboxes: ports.plannerSandboxes,
        timeoutMs: config.timeouts.planMs,
      },
      build: {
        ...common,
        plans,
        approvals,
        adapter: ports.adapter,
        sandboxes: ports.buildSandboxes,
        patches,
        baseCommit,
        sandboxConfig,
        timeoutMs: config.timeouts.buildMs,
        faultInjector: createFaultInjector({ faults, evidence }),
      },
      verify: {
        ...common,
        patches,
        sandboxes: ports.verifierSandboxes,
        baseCommit,
        sandboxConfig,
        timeoutMs: config.timeouts.verifyMs,
        faults,
        finalFailureReason: 'repair_exhausted',
      },
      repair: {
        ...common,
        adapter: ports.adapter,
        sandboxes: ports.buildSandboxes,
        patches,
        baseCommit,
        sandboxConfig,
        timeoutMs: config.timeouts.repairMs,
      },
      deliver: {
        ...common,
        patches,
        approvals,
        delivery: ports.delivery,
        baseCommit,
      },
    };
    graphs.set(orgId, graph);
    return graph;
  }

  // One drive per run at a time: a second call waits for the first, then re-reads the state.
  const inFlight = new Map<string, Promise<unknown>>();
  const background = new Set<Promise<unknown>>();

  async function drive(orgId: OrgId, runId: string): Promise<DriveResult> {
    const g = graphFor(orgId);
    for (let step = 0; step < MAX_STEPS; step++) {
      const run = (await g.runStore.listNonTerminal()).find((r) => r.runId === runId);
      if (!run) return { status: 'gone' };
      const state = run.state;
      switch (state) {
        case 'DEFINED': {
          const r = await runPlanStep(g.plan, runId);
          if (r.outcome === 'escalated') return { status: 'terminal', state: 'FAILED' };
          break;
        }
        case 'PLANNED': {
          // Check first, so a waiting run does not append a refusal to the evidence on every poll.
          const check = await g.approvals.check(
            planApprovalSubject(runId),
            await g.plans.get(runId),
          );
          if (!check.ok) return { status: 'waiting', state, for: 'plan' };
          const r = await runBuildStep(g.build, runId);
          if (r.outcome === 'refused') return { status: 'waiting', state, for: 'plan' };
          if (r.outcome === 'failed') return { status: 'terminal', state: 'FAILED' };
          break;
        }
        case 'BUILDING':
          // Sandboxes do not survive a restart and BUILDING has no way back: end the run.
          await transitionRun(g.runStore, runId, 'FAILED', { reason: 'interrupted_during_build' });
          return { status: 'terminal', state: 'FAILED' };
        case 'VERIFYING': {
          const r = await runVerifyStep(g.verify, runId);
          if (r.outcome === 'refused') return { status: 'stalled', state, reason: r.reason };
          if (r.outcome === 'error') return { status: 'terminal', state: 'FAILED' };
          break;
        }
        case 'REPAIRING': {
          const r = await runRepairStep(g.repair, runId);
          if (r.outcome === 'failed') return { status: 'terminal', state: 'FAILED' };
          break;
        }
        case 'AWAITING_APPROVAL': {
          const verified = (await g.evidence.list(runId))
            .filter((e) => e.kind === 'verify_result')
            .at(-1)?.payload as { bindingHash?: unknown } | undefined;
          const check = await g.approvals.check(
            deliveryApprovalSubject(runId),
            verified?.bindingHash,
          );
          if (!check.ok) return { status: 'waiting', state, for: 'delivery' };
          const r = await runDeliverStep(g.deliver, runId);
          if (r.outcome === 'refused') return { status: 'stalled', state, reason: r.reason };
          if (r.outcome === 'error') return { status: 'stalled', state, reason: r.reason };
          return { status: 'terminal', state: 'DELIVERED' };
        }
        case 'DELIVERED':
        case 'FAILED':
        case 'CANCELLED':
          return { status: 'terminal', state };
        default: {
          const unreachable: never = state;
          return unreachable;
        }
      }
    }
    return { status: 'stalled', state: 'VERIFYING', reason: 'step_limit' };
  }

  function runPipeline(orgIdRaw: string, runId: string): Promise<DriveResult> {
    const orgId = parseOrgId(orgIdRaw);
    orgs.add(orgId);
    const previous = inFlight.get(runId) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(() => drive(orgId, runId));
    inFlight.set(runId, next);
    void next
      .finally(() => {
        if (inFlight.get(runId) === next) inFlight.delete(runId);
      })
      .catch(() => undefined);
    return next;
  }

  async function driveOrg(orgIdRaw: string): Promise<readonly DriveResult[]> {
    const orgId = parseOrgId(orgIdRaw);
    orgs.add(orgId);
    const open = await graphFor(orgId).runStore.listNonTerminal();
    return Promise.all(open.map((r) => runPipeline(orgId, r.runId)));
  }

  /** Fire and forget after an API write. Errors are logged by code only, never rethrown. */
  function kick(orgId: string): void {
    const task = driveOrg(orgId)
      .catch((error: unknown) => {
        log({
          level: 'error',
          msg: 'drive failed',
          code: error instanceof Error ? error.name : 'unknown',
        });
      })
      .finally(() => background.delete(task));
    background.add(task);
  }

  const store = new DrivingApiStore(config.db, (orgId) => {
    orgs.add(orgId);
    // The request transaction commits after the handler returns: drive a moment later.
    // A drive that still sees the old state returns 'waiting'; the poll in main.ts retries.
    const delayed = new Promise<void>((resolve) => {
      setTimeout(resolve, KICK_DELAY_MS).unref();
    }).then(() => kick(orgId));
    background.add(delayed);
    void delayed.finally(() => background.delete(delayed));
  });

  const server = buildApiServer({
    executor: config.executor,
    store,
    runStoreFor: (orgId, tx) =>
      tx === null || tx === undefined
        ? new PgRunStore(config.db, parseOrgId(orgId))
        : new PgTxRunStore(tx as TenantTx, parseOrgId(orgId)),
    newRequestId: overrides.newRequestId ?? (() => crypto.randomUUID()),
    publicOrigin: config.publicOrigin,
    ...(config.apiPollMs === undefined ? {} : { pollMs: config.apiPollMs }),
  });

  return {
    api: server,
    runPipeline,
    driveOrg,
    async resume() {
      for (const orgId of orgs) await driveOrg(orgId);
    },
    async idle() {
      while (background.size > 0 || inFlight.size > 0) {
        await Promise.allSettled([...background, ...inFlight.values()]);
      }
    },
    async close() {
      await server.app.close();
    },
  };
}
