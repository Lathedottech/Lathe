/**
 * P11-07: cross-tenant check against the deployed apps.
 *
 * For each app it reads the tenant contract (apps/<app>/src/tenant-contract.ts) and checks:
 *   1. every route called without signing in answers 401;
 *   2. org A creates a record, org A can read it, and org B opening it gets 404;
 *   3. org B's list does not contain the record.
 *
 * Run from the repository root, with the demo password in the shell (never in a file):
 *   $env:LATHE_TEST_PASSWORD = '<demo password>'
 *   pnpm exec tsx tests/e2e/deployed/cross-tenant.ts
 * Optional: SUPPORT_DESK_URL and TEAM_OPERATIONS_URL override the live URLs.
 * The script never prints the password, cookies or session values.
 */
import { tenantContract as supportDeskContract } from '../../../apps/support-desk/src/tenant-contract';
import { tenantContract as teamOperationsContract } from '../../../apps/team-operations/src/tenant-contract';
import { SEED_ORGS as supportDeskOrgs } from '../../../apps/support-desk/src/server/seed-data';
import { SEED_ORGS as teamOperationsOrgs } from '../../../apps/team-operations/src/server/seed-data';

interface ContractAction {
  readonly id: string;
  readonly kind: string;
  readonly http?: { readonly method: string; readonly path: string };
  readonly sample?: Readonly<Record<string, unknown>>;
}

interface AppUnderTest {
  readonly name: string;
  readonly baseUrl: string;
  readonly actions: readonly ContractAction[];
  readonly orgs: { readonly a: { readonly id: string }; readonly b: { readonly id: string } };
}

const password = process.env['LATHE_TEST_PASSWORD'];
if (!password) {
  console.error('LATHE_TEST_PASSWORD is not set in this shell. Nothing was run.');
  process.exit(2);
}

const APPS: readonly AppUnderTest[] = [
  {
    name: 'support-desk',
    baseUrl: process.env['SUPPORT_DESK_URL'] ?? 'https://lathe-demo-support-desk.vercel.app',
    actions: (supportDeskContract as unknown as { actions: readonly ContractAction[] }).actions,
    orgs: supportDeskOrgs,
  },
  {
    name: 'team-operations',
    baseUrl: process.env['TEAM_OPERATIONS_URL'] ?? 'https://lathe-demo-team-operations.vercel.app',
    actions: (teamOperationsContract as unknown as { actions: readonly ContractAction[] }).actions,
    orgs: teamOperationsOrgs,
  },
];

/** A UUID that exists in no org, used where a route needs an id before the auth check. */
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

let failures = 0;
function report(app: string, label: string, ok: boolean, detail: string): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${app} ${label} (${detail})`);
}

async function call(
  baseUrl: string,
  method: string,
  path: string,
  options: { body?: Readonly<Record<string, unknown>>; cookie?: string } = {},
): Promise<Response> {
  const headers: Record<string, string> = { origin: baseUrl };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.cookie !== undefined) headers['cookie'] = options.cookie;
  return fetch(new URL(path, baseUrl), {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    redirect: 'manual',
  });
}

/** Signs in and returns the session cookies (names and values stay in memory only). */
async function signIn(baseUrl: string, email: string): Promise<string> {
  const res = await call(baseUrl, 'POST', '/auth/sign-in/email', { body: { email, password } });
  if (!res.ok) throw new Error(`sign-in for ${email} returned HTTP ${res.status}`);
  return res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .filter((c): c is string => c !== undefined)
    .join('; ');
}

/** Finds the membership id of one org anywhere in the /v1/me response. */
function membershipFor(value: unknown, orgId: string): string | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = membershipFor(item, orgId);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    if (record['orgId'] === orgId && typeof record['membershipId'] === 'string') {
      return record['membershipId'];
    }
    for (const child of Object.values(record)) {
      const found = membershipFor(child, orgId);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

async function activate(app: AppUnderTest, cookie: string, orgId: string): Promise<string> {
  const me = await call(app.baseUrl, 'GET', '/v1/me', { cookie });
  const membershipId = membershipFor((await me.json()) as unknown, orgId);
  if (membershipId === undefined) throw new Error('no membership for this org in /v1/me');
  const res = await call(app.baseUrl, 'POST', '/v1/session/active-org', {
    body: { membershipId },
    cookie,
  });
  return `${res.status}`;
}

async function checkApp(app: AppUnderTest): Promise<void> {
  const http = app.actions.filter((a) => a.http !== undefined);

  // 1. Every route without a session answers 401.
  for (const action of http) {
    const { method, path } = action.http as { method: string; path: string };
    const res = await call(app.baseUrl, method, path.replace(/:[A-Za-z]+/g, UNKNOWN_ID), {
      body: method === 'GET' ? undefined : {},
    });
    report(app.name, `no session ${method} ${path}`, res.status === 401, `HTTP ${res.status}`);
  }

  // 2. Both orgs sign in and select their org.
  const cookieA = await signIn(app.baseUrl, `owner@${app.name}-org-a.test`);
  const cookieB = await signIn(app.baseUrl, `owner@${app.name}-org-b.test`);
  const activeA = await activate(app, cookieA, app.orgs.a.id);
  const activeB = await activate(app, cookieB, app.orgs.b.id);
  report(
    app.name,
    'org A and org B sign in and select their org',
    activeA === '200' && activeB === '200',
    `active-org HTTP ${activeA}, ${activeB}`,
  );

  // 3. Org A creates a record; the id comes from its response.
  const create = http.find((a) => a.kind === 'create');
  if (create === undefined) {
    report(app.name, 'contract has a create action', false, 'none found');
    return;
  }
  const created = create.http as { method: string; path: string };
  const createRes = await call(app.baseUrl, created.method, created.path, {
    body: create.sample ?? {},
    cookie: cookieA,
  });
  const createdJson = (await createRes.json().catch(() => undefined)) as unknown;
  const id =
    typeof createdJson === 'object' && createdJson !== null
      ? (createdJson as Record<string, unknown>)['id']
      : undefined;
  report(
    app.name,
    `org A creates a record via ${create.id}`,
    createRes.status === 201 && typeof id === 'string',
    `HTTP ${createRes.status}`,
  );
  if (typeof id !== 'string') return;

  // 4. Read the record: org A sees it, org B gets 404.
  const read = http.find((a) => a.kind === 'read');
  if (read !== undefined) {
    const readPath = (read.http as { path: string }).path.replace(/:[A-Za-z]+/g, id);
    const ownA = await call(app.baseUrl, 'GET', readPath, { cookie: cookieA });
    const otherB = await call(app.baseUrl, 'GET', readPath, { cookie: cookieB });
    report(app.name, 'org A reads its own record', ownA.status === 200, `HTTP ${ownA.status}`);
    report(
      app.name,
      'org B opening org A record gets 404',
      otherB.status === 404,
      `HTTP ${otherB.status}`,
    );
  }

  // 5. The list: org B does not see the record; org A does.
  const list = http.find((a) => a.kind === 'list');
  if (list !== undefined) {
    const listPath = (list.http as { path: string }).path;
    const listA = await call(app.baseUrl, 'GET', listPath, { cookie: cookieA });
    const listB = await call(app.baseUrl, 'GET', listPath, { cookie: cookieB });
    const textA = await listA.text();
    const textB = await listB.text();
    report(app.name, 'org A list contains the record', textA.includes(id), `HTTP ${listA.status}`);
    report(
      app.name,
      'org B list does not contain the record',
      !textB.includes(id),
      `HTTP ${listB.status}`,
    );
  }
}

for (const app of APPS) {
  console.log(`== ${app.name} at ${app.baseUrl}`);
  try {
    await checkApp(app);
  } catch (error: unknown) {
    failures += 1;
    console.log(
      `FAIL ${app.name} run aborted: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
  }
}

console.log(failures === 0 ? 'all cross-tenant checks passed' : `${failures} check(s) failed`);
process.exitCode = failures === 0 ? 0 : 1;
