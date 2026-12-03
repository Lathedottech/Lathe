import { randomUUID } from 'node:crypto';
import type { Action, ActionResult } from '@lathe/application-foundation';
import type { AppDeps } from '../../src/server/deps';
import { orgActions } from '../../src/server/members';
import { SEED_ORGS, SEED_PRINCIPALS } from '../../src/server/seed-data';

export type Org = 'a' | 'b';
export interface Session {
  readonly headers: Headers;
  readonly label: string;
}

export const call = <T>(
  deps: AppDeps,
  action: Action<T>,
  session: Session,
  input: Record<string, unknown>,
): Promise<ActionResult<T>> =>
  action(deps, { headers: session.headers, input, requestId: randomUUID() });

export function ok<T>(result: ActionResult<T>, what: string): T {
  if (!result.ok) throw new Error(`${what}: expected ok, got ${result.code}`);
  return result.value;
}

/** Signs in a seeded principal through Better Auth and makes its org the active one. */
export async function signIn(deps: AppDeps, org: Org, role: string): Promise<Session> {
  const principal = SEED_PRINCIPALS.find((p) => p.org === org && p.role === role);
  if (!principal) throw new Error(`no seed principal ${org}/${role}`);
  const res = await deps.auth.handler(
    new Request(`${deps.baseUrl}/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: deps.baseUrl },
      body: JSON.stringify({
        email: principal.email,
        password: process.env['LATHE_TEST_PASSWORD'],
      }),
    }),
  );
  if (res.status !== 200) throw new Error(`sign in ${org}/${role}: status ${res.status}`);
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');
  const session: Session = {
    headers: new Headers({ cookie, origin: deps.baseUrl }),
    label: `${org}-${role}`,
  };
  const me = ok(await call(deps, orgActions.getMe, session, {}), `getMe ${session.label}`) as {
    memberships: readonly { membershipId: string; orgId: string }[];
  };
  const membership = me.memberships.find((m) => m.orgId === SEED_ORGS[org].id);
  if (!membership) throw new Error(`${session.label} has no membership in org ${org}`);
  ok(
    await call(deps, orgActions.setActiveOrg, session, { membershipId: membership.membershipId }),
    `setActiveOrg ${session.label}`,
  );
  return session;
}

/** Ids of every article the session can list, following the cursor to the end. */
export async function listedIds(
  deps: AppDeps,
  list: Action<unknown>,
  session: Session,
): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 100; page++) {
    const input: Record<string, unknown> = { limit: 100 };
    if (cursor !== null) input['cursor'] = cursor;
    const value = ok(await call(deps, list, session, input), `list ${session.label}`) as {
      items: readonly { id: string }[];
      nextCursor: string | null;
    };
    ids.push(...value.items.map((i) => i.id));
    cursor = value.nextCursor;
    if (cursor === null) break;
  }
  return ids;
}
