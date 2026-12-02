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
/* global console */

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

  return fail(res, 404, 'not_found', 'not found');
}).listen(PORT, '127.0.0.1', () => console.log(`fake engine on ${PORT}`));
