// TEST FIXTURE: a fake Factory Engine for the Workspace e2e (P9-02, P9-04).
// It is NOT the Engine. It implements the C4 routes the shell and the project
// workspace use (me, active org, projects, specs, plans, runs and the spec and
// plan decisions) and Better Auth's /auth/sign-in/email and /auth/sign-out, with
// the same status codes and error shape. Every response it sends is validated by
// the Workspace against the C4 schemas, exactly like a real Engine response.
//
// It copies the rules of services/factory-engine/src/api that the UI shows:
// roles and permissions (authz.ts), separation of duties (the submitter cannot
// decide their own spec or plan), a decision bound to the content hash
// (stale_approval), and "a run needs an approved spec".
// It does NOT plan: when a run is created the fixture proposes a fixed two-task
// plan at once, standing in for the planner agent (P5-01). The real Engine
// creates the plan later, so a run first has no plan.
// The real-Engine run is a separate, labeled run (see docs/reports/P9-04-frontend.md).
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import process from 'node:process';
import { URL } from 'node:url';
/* global console, setTimeout, clearTimeout */

const PORT = Number(process.env.FAKE_ENGINE_PORT);
const PASSWORD = process.env.FAKE_ENGINE_PASSWORD;
const WORKSPACE_ORIGIN = process.env.FAKE_ENGINE_TRUSTED_ORIGIN;
if (!PORT || !PASSWORD || !WORKSPACE_ORIGIN) throw new Error('fake engine: missing env');

const READ = [
  'overview.read',
  'projects.read',
  'specs.read',
  'plans.read',
  'runs.read',
  'evidence.read',
  'verification.read',
  'delivery.read',
  'agents.read',
];
const OPERATE = ['projects.create', 'specs.submit', 'runs.create', 'runs.cancel'];
const APPROVE = ['specs.approve', 'plans.approve', 'delivery.approve'];
// Roles of services/factory-engine/src/api/authz.ts, plus one fixture role
// ("limited") that exists only here, to exercise a role without a permission.
const ROLE_PERMISSIONS = {
  owner: [...READ, ...OPERATE, ...APPROVE],
  operator: [...READ, ...OPERATE],
  approver: [...READ, ...APPROVE],
  viewer: READ,
  limited: ['runs.read'],
};

const ACME = '0a000000-0000-4000-8000-000000000001';
const GLOBEX = '0a000000-0000-4000-8000-000000000002';
const orgs = { [ACME]: 'Acme', [GLOBEX]: 'Globex' };

const users = [
  {
    id: '0b000000-0000-4000-8000-000000000001',
    name: 'Ada Owner',
    email: 'ada@lathe.test',
    memberships: [
      { membershipId: '0c000000-0000-4000-8000-000000000001', orgId: ACME, role: 'owner' },
      { membershipId: '0c000000-0000-4000-8000-000000000002', orgId: GLOBEX, role: 'viewer' },
    ],
  },
  {
    id: '0b000000-0000-4000-8000-000000000002',
    name: 'Lim Ited',
    email: 'limited@lathe.test',
    memberships: [
      { membershipId: '0c000000-0000-4000-8000-000000000003', orgId: ACME, role: 'limited' },
    ],
  },
  {
    id: '0b000000-0000-4000-8000-000000000003',
    name: 'Olly Operator',
    email: 'operator@lathe.test',
    memberships: [
      { membershipId: '0c000000-0000-4000-8000-000000000004', orgId: ACME, role: 'operator' },
    ],
  },
  {
    id: '0b000000-0000-4000-8000-000000000004',
    name: 'Alex Approver',
    email: 'approver@lathe.test',
    memberships: [
      { membershipId: '0c000000-0000-4000-8000-000000000005', orgId: ACME, role: 'approver' },
    ],
  },
];

const projects = {
  [ACME]: [
    {
      id: '0d000000-0000-4000-8000-000000000001',
      name: 'Support Desk KB',
      slug: 'support-desk-kb',
      targetApp: 'support-desk',
      repository: { owner: 'Lathedottech', name: 'Lathe' },
      createdAt: '2026-11-20T10:00:00.000Z',
    },
  ],
  [GLOBEX]: [
    {
      id: '0d000000-0000-4000-8000-000000000002',
      name: 'Team Ops Tasks',
      slug: 'team-ops-tasks',
      targetApp: 'team-operations',
      repository: null,
      createdAt: '2026-11-21T10:00:00.000Z',
    },
  ],
};

const agents = [
  {
    profile: 'planner',
    description: 'Drafts a task plan from a specification.',
    configSha256: 'a'.repeat(64),
  },
  {
    profile: 'builder',
    description: 'Writes the patch inside the sandbox.',
    configSha256: 'b'.repeat(64),
  },
  {
    profile: 'repair',
    description: 'Fixes a failed gate from its evidence.',
    configSha256: 'c'.repeat(64),
  },
];

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const nowIso = () => new Date().toISOString();
const SLUG = /^[a-z][a-z0-9-]{0,62}$/;

// Project workspace state. Every record carries its org; reads filter on the
// caller's active org, so another org's record is indistinguishable from a missing one.
/** @type {{ orgId: string, submittedBy: string, value: Record<string, unknown> }[]} */
const specs = [];
/** @type {{ orgId: string, value: Record<string, unknown> }[]} */
const plans = [];
/** @type {{ orgId: string, startedBy: string, value: Record<string, unknown> }[]} */
const runs = [];

/** True when `b` is an object whose keys are all in `allowed` and include every `required` key. */
function strict(b, required, optional = []) {
  if (typeof b !== 'object' || b === null || Array.isArray(b)) return false;
  const keys = Object.keys(b);
  return (
    required.every((k) => keys.includes(k)) &&
    keys.every((k) => [...required, ...optional].includes(k))
  );
}

/** The fixed plan the fixture proposes for every run. Stands in for the planner agent (P5-01). */
function proposePlan(orgId, specId) {
  const tasks = [
    {
      key: 'T1',
      title: 'Add the article model and its tenant table',
      paths: [
        'apps/support-desk/src/kb/articles.ts',
        'apps/support-desk/migrations/0004_articles.sql',
      ],
      acceptanceChecks: [
        'Articles are scoped to the active org',
        'An unknown article id returns 404',
      ],
      dependsOn: [],
    },
    {
      key: 'T2',
      title: 'Add the article routes',
      paths: ['apps/support-desk/src/kb/routes.ts'],
      acceptanceChecks: ['Every route declares a permission'],
      dependsOn: ['T1'],
    },
  ];
  const plan = {
    id: randomUUID(),
    specId,
    tasks,
    contentSha256: sha256(JSON.stringify(tasks)),
    status: 'proposed',
    createdAt: nowIso(),
  };
  plans.push({ orgId, value: plan });
  return plan;
}

const GATE_IDS = [
  'protected-paths',
  'static',
  'tests',
  'tenant-isolation',
  'rbac',
  'properties',
  'security',
];
const TERMINAL = ['DELIVERED', 'FAILED', 'CANCELLED'];
/** A spec whose title contains this marker makes its fault run fail every repair (FIXTURE ONLY). */
const UNREPAIRED_MARKER = '[fixture:unrepaired]';

/** Gate results as `lathe-verify` reports them: fail-fast, later gates `not_run`. */
function fixtureGates(failing) {
  let stopped = false;
  return GATE_IDS.map((gate, i) => {
    if (stopped)
      return {
        gate,
        status: 'not_run',
        durationMs: 0,
        summary: 'Not run: an earlier gate did not pass.',
        findings: [],
        artifacts: [],
      };
    if (gate === failing) {
      stopped = true;
      return {
        gate,
        status: 'failed',
        durationMs: 1900,
        summary: 'Cross-tenant read detected.',
        findings: [
          {
            ruleId: 'tenant-isolation/cross-org-read',
            message: 'Org B could read 3 tickets that belong to Org A.',
            severity: 'critical',
            path: 'apps/support-desk/src/tickets/list.ts',
            line: 42,
          },
        ],
        artifacts: [],
      };
    }
    return {
      gate,
      status: 'passed',
      durationMs: 300 + i * 120,
      summary: 'Passed.',
      findings: [],
      artifacts: [],
    };
  });
}

/**
 * FIXTURE ONLY (P9-05). The scripted events of one run's stream, in order. The real Engine
 * emits these from its run state machine; this is a stand-in for the UI tests and for running
 * the Workspace without an Engine. Shapes follow `RunEvent` (packages/shared-contracts/src/api.ts).
 *
 * - no fault: build, verify (all gates pass), AWAITING_APPROVAL;
 * - demo fault: tenant-isolation fails, one repair, verify again passes, AWAITING_APPROVAL;
 * - demo fault and a spec titled with UNREPAIRED_MARKER: every repair fails, FAILED after 3.
 * Timestamps derive from the run's creation time, so a replay is identical.
 */
function buildRunScript(run, unrepaired) {
  const steps = [];
  const state = (from, to) => steps.push({ type: 'state_changed', from, to });
  let agentSeq = 0;
  const agent = (event) =>
    steps.push({
      type: 'agent_event',
      event: { sessionId: 'fixture-session', ...event, seq: agentSeq++ },
    });
  const work = (profile, text, file) => {
    agent({ type: 'agent_message_chunk', text });
    agent({
      type: 'tool_call',
      toolCallId: `${profile}-1`,
      title: `Edit ${file}`,
      status: 'in_progress',
      input: { path: file },
    });
    agent({
      type: 'tool_call_update',
      toolCallId: `${profile}-1`,
      status: 'completed',
      output: 'ok',
    });
    agent({ type: 'turn_end', stopReason: 'end_turn' });
  };

  state(null, 'DEFINED');
  state('DEFINED', 'PLANNED');
  state('PLANNED', 'BUILDING');
  work(
    'builder',
    'Adding the article model and its routes.',
    'apps/support-desk/src/kb/articles.ts',
  );
  if (run.faultInjection !== null)
    steps.push({ type: 'fault_injected', name: run.faultInjection, label: 'injected by Lathe' });
  state('BUILDING', 'VERIFYING');
  for (let attempt = 0; ; attempt++) {
    const fails = run.faultInjection !== null && (unrepaired || attempt === 0);
    for (const result of fixtureGates(fails ? 'tenant-isolation' : null))
      steps.push({ type: 'gate_result', attempt, result });
    if (!fails) {
      state('VERIFYING', 'AWAITING_APPROVAL');
      break;
    }
    if (attempt === 3) {
      state('VERIFYING', 'FAILED');
      break;
    }
    state('VERIFYING', 'REPAIRING');
    work(
      'repair',
      'Restoring the org filter in the ticket query.',
      'apps/support-desk/src/tickets/list.ts',
    );
    state('REPAIRING', 'VERIFYING');
  }
  const base = Date.parse(run.createdAt);
  return steps.map((step, seq) => {
    const at = new Date(base + seq * 1000).toISOString();
    return {
      runId: run.id,
      seq,
      at,
      ...step,
      ...(step.type === 'agent_event' ? { event: { ...step.event, at } } : {}),
    };
  });
}

/** Runs whose first stream was already cut once (FAKE_ENGINE_DROP_ONCE). */
const droppedOnce = new Set();

// ---- Verification, evidence, patches and delivery (P9-06). FIXTURE, derived from the run script. ----
// Everything below is computed from `buildRunScript`, only up to the last event the run's stream
// has emitted (`progress`), with real sha256 hashes, so the UI's own checks can pass or fail.
// A spec titled with TAMPERED_MARKER makes the Engine "send" data that is valid in shape but altered
// after hashing, to prove the UI flags it. Nothing here is an Engine result.
const TAMPERED_MARKER = '[fixture:tampered]';
const FIXTURE_COMMIT = 'a'.repeat(40);
const FIXTURE_HARNESS = 'b'.repeat(64);
const FIXTURE_POLICY = 'c'.repeat(64);
/** runId -> highest `seq` the run's stream has emitted. */
const progress = new Map();

const specTitleOf = (org, run) =>
  String(specs.find((x) => x.orgId === org && x.value.id === run.specId)?.value.title ?? '');
const scriptOf = (org, run) =>
  buildRunScript(run, specTitleOf(org, run).includes(UNREPAIRED_MARKER));
const reachedOf = (org, run) => scriptOf(org, run).slice(0, (progress.get(run.id) ?? -1) + 1);
const projectOf = (org, run) => (projects[org] ?? []).find((p) => p.id === run.projectId);

function reportsOf(org, run) {
  const byAttempt = new Map();
  for (const e of reachedOf(org, run)) {
    if (e.type !== 'gate_result') continue;
    byAttempt.set(e.attempt, [...(byAttempt.get(e.attempt) ?? []), e]);
  }
  const tampered = specTitleOf(org, run).includes(TAMPERED_MARKER);
  const attempts = [...byAttempt.entries()].filter(([, evs]) => evs.length === GATE_IDS.length);
  return attempts.map(([, evs], index) => {
    const gates = evs.map((e) => e.result);
    const failed = gates.some((g) => g.status === 'failed');
    const preimage = [
      'lathe-verify/v1',
      FIXTURE_COMMIT,
      FIXTURE_HARNESS,
      FIXTURE_POLICY,
      ...gates.map((g) => `${g.gate}=${g.status}`),
    ];
    const report = {
      schemaVersion: 1,
      app: projectOf(org, run)?.targetApp ?? 'support-desk',
      commit: FIXTURE_COMMIT,
      harnessSha256: FIXTURE_HARNESS,
      policySha256: FIXTURE_POLICY,
      resultHash: sha256(preimage.join('\n') + '\n'),
      startedAt: evs[0].at,
      finishedAt: evs.at(-1).at,
      overall: failed ? 'failed' : 'passed',
      gates,
      faultInjection:
        failed && run.faultInjection !== null
          ? { name: run.faultInjection, label: 'injected by Lathe' }
          : null,
    };
    // Altered after hashing: valid in shape, but the hash no longer matches the content.
    return tampered && index === attempts.length - 1
      ? { ...report, harnessSha256: 'd'.repeat(64) }
      : report;
  });
}

function evidenceOf(org, run) {
  const rows = [];
  let patches = 0;
  let gateCount = 0;
  const add = (kind, summary) => rows.push({ kind, summary });
  for (const e of reachedOf(org, run)) {
    if (e.type === 'state_changed') {
      add('state_change', `State ${e.from ?? 'none'} to ${e.to}`);
      if (e.to === 'VERIFYING') {
        add('patch', `Patch of attempt ${patches} recorded`);
        patches += 1;
      }
    } else if (e.type === 'fault_injected') {
      add('fault_injection', `Demo fault ${e.name} (${e.label})`);
    } else if (e.type === 'gate_result') {
      add('gate_result', `Gate ${e.result.gate} ${e.result.status}, attempt ${e.attempt}`);
      gateCount += 1;
      if (gateCount % GATE_IDS.length === 0)
        add('verification_report', `Verification report of attempt ${e.attempt}`);
    }
  }
  let previous = null;
  const entries = rows.map((row, seq) => {
    const sha = sha256(JSON.stringify({ runId: run.id, seq, ...row, prev: previous }));
    const entry = {
      runId: run.id,
      seq,
      kind: row.kind,
      sha256: sha,
      prevSha256: previous,
      at: new Date(Date.parse(run.createdAt) + seq * 1000).toISOString(),
      summary: row.summary,
    };
    previous = sha;
    return entry;
  });
  // Altered after hashing: one link now names a hash that is not the previous entry's.
  if (specTitleOf(org, run).includes(TAMPERED_MARKER) && entries.length > 5)
    entries[4] = { ...entries[4], prevSha256: sha256('altered') };
  return entries;
}

function patchOf(org, run, attempt) {
  const count = reachedOf(org, run).filter(
    (e) => e.type === 'state_changed' && e.to === 'VERIFYING',
  ).length;
  if (!Number.isInteger(attempt) || attempt < 0 || attempt >= count) return null;
  const article = [
    'diff --git a/apps/support-desk/src/kb/articles.ts b/apps/support-desk/src/kb/articles.ts',
    'new file mode 100644',
    '--- /dev/null',
    '+++ b/apps/support-desk/src/kb/articles.ts',
    '@@ -0,0 +1,3 @@',
    '+export const articles = tenantTable("articles", {',
    '+  title: text("title").notNull(),',
    '+});',
  ];
  const tickets = (fromLine, toLine) => [
    'diff --git a/apps/support-desk/src/tickets/list.ts b/apps/support-desk/src/tickets/list.ts',
    '--- a/apps/support-desk/src/tickets/list.ts',
    '+++ b/apps/support-desk/src/tickets/list.ts',
    '@@ -42,1 +42,1 @@',
    `-${fromLine}`,
    `+${toLine}`,
  ];
  const lines =
    attempt === 0
      ? run.faultInjection !== null
        ? [
            ...article,
            ...tickets(
              '  .where(eq(tickets.orgId, orgId))',
              '  // injected by Lathe: org filter dropped\n  .where(sql`true`)',
            ),
          ]
        : article
      : tickets('  .where(sql`true`)', '  .where(eq(tickets.orgId, orgId))');
  const diff = lines.join('\n') + '\n';
  const files =
    attempt === 0
      ? [
          'apps/support-desk/src/kb/articles.ts',
          ...(run.faultInjection !== null ? ['apps/support-desk/src/tickets/list.ts'] : []),
        ]
      : ['apps/support-desk/src/tickets/list.ts'];
  const patch = { baseCommit: FIXTURE_COMMIT, diff, files, sha256: sha256(diff) };
  // Altered after hashing: the diff text changed, the hash did not.
  return specTitleOf(org, run).includes(TAMPERED_MARKER) && attempt === count - 1
    ? { runId: run.id, attempt, patch: { ...patch, diff: diff + '+// altered\n' } }
    : { runId: run.id, attempt, patch };
}

function deliveryOf(org, run) {
  if (run.state !== 'AWAITING_APPROVAL' && run.state !== 'DELIVERED') return null;
  const slug = projectOf(org, run)?.slug ?? 'project';
  return {
    runId: run.id,
    branch: `lathe/${slug}/${run.id}`,
    prNumber: 7,
    // A fixture address: no real pull request exists.
    prUrl: 'https://github.example/lathe/pull/7',
    draft: true,
    checks: 'pending',
    updatedAt: run.updatedAt,
  };
}

/** token -> { userId, activeOrgId } */
const sessions = new Map();
const COOKIE = 'lathe.session_token';

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(body === undefined ? '' : JSON.stringify(body));
}
const fail = (res, status, code, message) =>
  send(res, status, { code, message, requestId: randomUUID() });

function session(req) {
  const raw = req.headers.cookie ?? '';
  const token = raw
    .split(';')
    .map((p) => p.trim().split('='))
    .find(([k]) => k === COOKIE)?.[1];
  if (!token) return null;
  const s = sessions.get(token);
  return s ? { token, ...s, user: users.find((u) => u.id === s.userId) } : null;
}

function permissions(s) {
  const m = s.user.memberships.find((x) => x.orgId === s.activeOrgId);
  return m ? ROLE_PERMISSIONS[m.role] : [];
}

function me(s) {
  return {
    user: { id: s.user.id, name: s.user.name, email: s.user.email },
    memberships: s.user.memberships.map((m) => ({ ...m, orgName: orgs[m.orgId] })),
    activeOrgId: s.activeOrgId,
    permissions: permissions(s),
  };
}

async function body(req) {
  let text = '';
  for await (const chunk of req) text += chunk;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://fake-engine');
  const path = url.pathname;

  // Like Better Auth: cookie-bearing POSTs must come from a trusted origin.
  if (req.method === 'POST' && req.headers.origin !== WORKSPACE_ORIGIN)
    return fail(res, 403, 'forbidden', 'untrusted origin');

  if (req.method === 'POST' && path === '/auth/sign-in/email') {
    const b = await body(req);
    const user = users.find((u) => u.email === b?.email);
    if (!user || b?.password !== PASSWORD)
      return send(res, 401, {
        code: 'INVALID_EMAIL_OR_PASSWORD',
        message: 'Invalid email or password',
      });
    const token = randomBytes(24).toString('base64url');
    // A new session has no active org; the user picks one (like the foundation).
    sessions.set(token, { userId: user.id, activeOrgId: null });
    return send(
      res,
      200,
      { ok: true },
      {
        'set-cookie': `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax`,
      },
    );
  }

  const s = session(req);

  if (req.method === 'POST' && path === '/auth/sign-out') {
    if (s) sessions.delete(s.token);
    return send(
      res,
      200,
      { success: true },
      {
        'set-cookie': `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
      },
    );
  }

  if (!path.startsWith('/v1/')) return fail(res, 404, 'not_found', 'not found');
  if (!s) return fail(res, 401, 'unauthenticated', 'sign in first');

  if (req.method === 'GET' && path === '/v1/me') return send(res, 200, me(s));

  if (req.method === 'POST' && path === '/v1/session/active-org') {
    const b = await body(req);
    const m = s.user.memberships.find((x) => x.membershipId === b?.membershipId);
    if (!m || Object.keys(b).length !== 1) return fail(res, 404, 'not_found', 'not found');
    sessions.set(s.token, { userId: s.userId, activeOrgId: m.orgId });
    return send(res, 200, me({ ...s, activeOrgId: m.orgId }));
  }

  const need = (perm) => {
    if (permissions(s).includes(perm)) return true;
    fail(res, 403, 'forbidden', `your role lacks ${perm}`);
    return false;
  };

  if (req.method === 'GET' && path === '/v1/projects') {
    if (!need('projects.read')) return;
    return send(res, 200, { items: projects[s.activeOrgId] ?? [], nextCursor: null });
  }
  const project = /^\/v1\/projects\/([^/]+)$/.exec(path);
  if (req.method === 'GET' && project) {
    if (!need('projects.read')) return;
    const p = (projects[s.activeOrgId] ?? []).find((x) => x.id === project[1]);
    // Another org's project is indistinguishable from a missing one.
    return p ? send(res, 200, p) : fail(res, 404, 'not_found', 'not found');
  }
  if (req.method === 'GET' && path === '/v1/agents') {
    if (!need('agents.read')) return;
    return send(res, 200, agents);
  }

  // ---- Project workspace (P9-04) ----
  const org = s.activeOrgId;
  const projectIn = (id) => (projects[org] ?? []).find((x) => x.id === id);
  const specIn = (id) => specs.find((x) => x.orgId === org && x.value.id === id);
  const planIn = (id) => plans.find((x) => x.orgId === org && x.value.id === id);
  const approval = (subjectType, subjectId, b, contentSha256) => ({
    id: randomUUID(),
    subjectType,
    subjectId,
    contentSha256,
    decision: b.decision,
    approverId: s.user.id,
    decidedAt: nowIso(),
  });
  const validDecision = (b) =>
    strict(b, ['decision', 'contentSha256']) &&
    ['approved', 'rejected'].includes(b.decision) &&
    /^[a-f0-9]{64}$/.test(b.contentSha256);

  // Same counts as the Engine's store (services/factory-engine/src/api/memory-store.ts, #57).
  if (req.method === 'GET' && path === '/v1/overview') {
    if (!need('overview.read')) return;
    const orgRuns = runs.filter((x) => x.orgId === org).map((x) => x.value);
    const pending =
      specs.filter((x) => x.orgId === org && x.value.status === 'submitted').length +
      plans.filter((x) => x.orgId === org && x.value.status === 'proposed').length +
      orgRuns.filter((r) => r.state === 'AWAITING_APPROVAL').length;
    return send(res, 200, {
      activeProjects: (projects[org] ?? []).length,
      runningRuns: orgRuns.filter((r) => ['BUILDING', 'VERIFYING', 'REPAIRING'].includes(r.state))
        .length,
      pendingApprovals: pending,
      // This fixture records no verification reports.
      verification: { passed: 0, failed: 0 },
      recentRuns: [...orgRuns].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20),
    });
  }

  if (req.method === 'POST' && path === '/v1/projects') {
    if (!need('projects.create')) return;
    const b = await body(req);
    if (
      !strict(b, ['name', 'slug', 'targetApp']) ||
      typeof b.name !== 'string' ||
      b.name.length === 0 ||
      b.name.length > 120 ||
      !SLUG.test(b.slug) ||
      !SLUG.test(b.targetApp)
    )
      return fail(res, 400, 'validation_failed', 'invalid project');
    const created = {
      id: randomUUID(),
      name: b.name,
      slug: b.slug,
      targetApp: b.targetApp,
      repository: null,
      createdAt: nowIso(),
    };
    (projects[org] ??= []).push(created);
    return send(res, 201, created);
  }

  const projectSpecs = /^\/v1\/projects\/([^/]+)\/specs$/.exec(path);
  if (projectSpecs) {
    const projectId = projectSpecs[1];
    if (req.method === 'GET') {
      if (!need('specs.read')) return;
      if (!projectIn(projectId)) return fail(res, 404, 'not_found', 'not found');
      const items = specs
        .filter((x) => x.orgId === org && x.value.projectId === projectId)
        .map((x) => x.value);
      return send(res, 200, { items, nextCursor: null });
    }
    if (req.method === 'POST') {
      if (!need('specs.submit')) return;
      const b = await body(req);
      if (
        !strict(b, ['title', 'body'], ['supersedes']) ||
        typeof b.title !== 'string' ||
        b.title.length === 0 ||
        typeof b.body !== 'string' ||
        b.body.length === 0
      )
        return fail(res, 400, 'validation_failed', 'invalid specification');
      if (!projectIn(projectId)) return fail(res, 404, 'not_found', 'not found');
      let version = 1;
      if (b.supersedes !== undefined) {
        const old = specIn(b.supersedes);
        if (!old || old.value.projectId !== projectId)
          return fail(res, 404, 'not_found', 'not found');
        old.value = { ...old.value, status: 'superseded' };
        version = old.value.version + 1;
      }
      const value = {
        id: randomUUID(),
        projectId,
        version,
        title: b.title,
        body: b.body,
        contentSha256: sha256(b.body),
        status: 'submitted',
        createdAt: nowIso(),
      };
      specs.push({ orgId: org, submittedBy: s.user.id, value });
      return send(res, 201, value);
    }
  }

  const spec = /^\/v1\/specs\/([^/]+)$/.exec(path);
  if (req.method === 'GET' && spec) {
    if (!need('specs.read')) return;
    const found = specIn(spec[1]);
    return found ? send(res, 200, found.value) : fail(res, 404, 'not_found', 'not found');
  }

  const specDecision = /^\/v1\/specs\/([^/]+)\/decision$/.exec(path);
  if (req.method === 'POST' && specDecision) {
    if (!need('specs.approve')) return;
    const b = await body(req);
    if (!validDecision(b)) return fail(res, 400, 'validation_failed', 'invalid decision');
    const found = specIn(specDecision[1]);
    if (!found) return fail(res, 404, 'not_found', 'not found');
    // Separation of duties: the submitter cannot decide their own specification.
    if (found.submittedBy === s.user.id) return fail(res, 403, 'forbidden', 'not allowed');
    if (found.value.status !== 'submitted')
      return fail(res, 409, 'invalid_state_transition', 'not allowed in the current state');
    if (b.contentSha256 !== found.value.contentSha256)
      return fail(res, 409, 'stale_approval', 'the content changed after it was shown');
    if (b.decision === 'approved') found.value = { ...found.value, status: 'approved' };
    return send(res, 201, approval('spec', found.value.id, b, found.value.contentSha256));
  }

  const plan = /^\/v1\/plans\/([^/]+)$/.exec(path);
  if (req.method === 'GET' && plan) {
    if (!need('plans.read')) return;
    const found = planIn(plan[1]);
    return found ? send(res, 200, found.value) : fail(res, 404, 'not_found', 'not found');
  }

  const planDecision = /^\/v1\/plans\/([^/]+)\/decision$/.exec(path);
  if (req.method === 'POST' && planDecision) {
    if (!need('plans.approve')) return;
    const b = await body(req);
    if (!validDecision(b)) return fail(res, 400, 'validation_failed', 'invalid decision');
    const found = planIn(planDecision[1]);
    if (!found) return fail(res, 404, 'not_found', 'not found');
    // Separation of duties: the submitter of the plan's specification cannot decide its plan.
    if (specIn(found.value.specId)?.submittedBy === s.user.id)
      return fail(res, 403, 'forbidden', 'not allowed');
    if (found.value.status !== 'proposed')
      return fail(res, 409, 'invalid_state_transition', 'not allowed in the current state');
    if (b.contentSha256 !== found.value.contentSha256)
      return fail(res, 409, 'stale_approval', 'the content changed after it was shown');
    found.value = { ...found.value, status: b.decision === 'approved' ? 'approved' : 'rejected' };
    return send(res, 201, approval('plan', found.value.id, b, found.value.contentSha256));
  }

  const projectRuns = /^\/v1\/projects\/([^/]+)\/runs$/.exec(path);
  if (projectRuns) {
    const projectId = projectRuns[1];
    if (req.method === 'GET') {
      if (!need('runs.read')) return;
      if (!projectIn(projectId)) return fail(res, 404, 'not_found', 'not found');
      const items = runs
        .filter((x) => x.orgId === org && x.value.projectId === projectId)
        .map((x) => x.value);
      return send(res, 200, { items, nextCursor: null });
    }
    if (req.method === 'POST') {
      if (!need('runs.create')) return;
      const b = await body(req);
      if (
        !strict(b, ['specId', 'demo', 'faultInjection']) ||
        typeof b.demo !== 'boolean' ||
        (b.faultInjection !== null && b.faultInjection !== 'drop-tenant-filter') ||
        (b.faultInjection !== null && !b.demo)
      )
        return fail(res, 400, 'validation_failed', 'invalid run');
      if (!projectIn(projectId)) return fail(res, 404, 'not_found', 'not found');
      const base = specIn(b.specId);
      if (!base || base.value.projectId !== projectId)
        return fail(res, 404, 'not_found', 'not found');
      if (base.value.status !== 'approved')
        return fail(res, 409, 'conflict', 'the spec is not approved');
      const created = nowIso();
      const proposed = proposePlan(org, base.value.id);
      const value = {
        id: randomUUID(),
        projectId,
        specId: base.value.id,
        planId: proposed.id,
        state: 'PLANNED',
        demo: b.demo,
        faultInjection: b.faultInjection,
        repairAttempts: 0,
        createdAt: created,
        updatedAt: created,
      };
      runs.push({ orgId: org, startedBy: s.user.id, value });
      return send(res, 201, value);
    }
  }

  const oneRun = /^\/v1\/runs\/([^/]+)$/.exec(path);
  if (req.method === 'GET' && oneRun) {
    if (!need('runs.read')) return;
    const found = runs.find((x) => x.orgId === org && x.value.id === oneRun[1]);
    return found ? send(res, 200, found.value) : fail(res, 404, 'not_found', 'not found');
  }

  // ---- Verification, evidence, patches, delivery (P9-06). FIXTURE, see buildRunScript. ----
  const runPart = /^\/v1\/runs\/([^/]+)\/(verification|evidence|delivery|patches\/(\d+))$/.exec(
    path,
  );
  if (req.method === 'GET' && runPart) {
    const found = runs.find((x) => x.orgId === org && x.value.id === runPart[1]);
    const part = runPart[2].split('/')[0];
    const permission = {
      verification: 'verification.read',
      evidence: 'evidence.read',
      patches: 'evidence.read',
      delivery: 'delivery.read',
    }[part];
    if (!need(permission)) return;
    if (!found) return fail(res, 404, 'not_found', 'not found');
    const run = found.value;
    if (part === 'verification') return send(res, 200, reportsOf(org, run));
    if (part === 'delivery') return send(res, 200, deliveryOf(org, run));
    if (part === 'patches') {
      const view = patchOf(org, run, Number(runPart[3]));
      return view ? send(res, 200, view) : fail(res, 404, 'not_found', 'not found');
    }
    // Evidence is a cursor-paginated list. The cursor is the index of the next entry.
    const all = evidenceOf(org, run);
    const limit = Number(url.searchParams.get('limit') ?? 25);
    const start = Number(url.searchParams.get('cursor') ?? 0);
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isInteger(start) ||
      start < 0
    )
      return fail(res, 400, 'validation_failed', 'invalid page');
    const items = all.slice(start, start + limit);
    const next = start + limit < all.length ? String(start + limit) : null;
    return send(res, 200, { items, nextCursor: next });
  }

  // ---- Run event stream (P9-05). FIXTURE: a scripted run, not an Engine run. ----
  const runEvents = /^\/v1\/runs\/([^/]+)\/events$/.exec(path);
  if (req.method === 'GET' && runEvents) {
    if (!need('runs.read')) return;
    const found = runs.find((x) => x.orgId === org && x.value.id === runEvents[1]);
    if (!found) return fail(res, 404, 'not_found', 'not found');
    const header = req.headers['last-event-id'];
    const raw = url.searchParams.get('after') ?? header;
    const after = raw === null || raw === undefined ? -1 : Number(raw);
    if (!Number.isInteger(after) || after < -1)
      return fail(res, 400, 'bad_request', 'invalid resume id');
    const unrepaired = specs.some(
      (x) =>
        x.orgId === org &&
        x.value.id === found.value.specId &&
        String(x.value.title).includes(UNREPAIRED_MARKER),
    );
    const script = buildRunScript(found.value, unrepaired);
    // Like the real Engine: named events, `id: <seq>`, no keepalive comments.
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
    });
    res.write('retry: 300\n\n');
    const cutAfter = 7;
    const cut = process.env.FAKE_ENGINE_DROP_ONCE === '1' && !droppedOnce.has(found.value.id);
    let timer;
    let i = after + 1;
    const pump = () => {
      const event = script[i];
      if (event === undefined) {
        // Like the real Engine, a finished run ends its stream. Otherwise it stays open.
        if (TERMINAL.includes(found.value.state)) res.end();
        return;
      }
      if (cut && i > cutAfter) {
        droppedOnce.add(found.value.id);
        req.socket.destroy();
        return;
      }
      res.write(`id: ${event.seq}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
      progress.set(found.value.id, Math.max(progress.get(found.value.id) ?? -1, event.seq));
      if (event.type === 'state_changed') {
        // Derived from the script prefix, so a replay or a reconnect never double counts.
        const repairs = script.slice(0, event.seq + 1).filter((e) => e.to === 'REPAIRING').length;
        found.value = {
          ...found.value,
          state: event.to,
          repairAttempts: repairs,
          updatedAt: event.at,
        };
      }
      i += 1;
      timer = setTimeout(pump, 120);
    };
    req.on('close', () => clearTimeout(timer));
    pump();
    return;
  }

  return fail(res, 404, 'not_found', 'not found');
}).listen(PORT, '127.0.0.1', () => console.log(`fake engine on ${PORT}`));
