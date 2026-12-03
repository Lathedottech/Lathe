// Smoke check of the running apps (P11-03). Needs no credentials and prints no secrets.
// Usage: node tests/e2e/deploy-smoke/smoke.mjs
// Override the targets with SMOKE_SUPPORT_DESK_URL and SMOKE_TEAM_OPERATIONS_URL.
/* global console, fetch, URL */
import process from 'node:process';

const targets = [
  { name: 'support-desk', base: process.env.SMOKE_SUPPORT_DESK_URL ?? 'http://localhost:3101' },
  {
    name: 'team-operations',
    base: process.env.SMOKE_TEAM_OPERATIONS_URL ?? 'http://localhost:3102',
  },
];

const failures = [];

function check(label, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail ? ` (${detail})` : ''}`);
  if (!ok) failures.push(label);
}

for (const t of targets) {
  // The auth route answers for a visitor with no session: 200 with a null session.
  const session = await fetch(new URL('/auth/get-session', t.base), { redirect: 'manual' });
  check(`${t.name} auth get-session answers`, session.status === 200, `HTTP ${session.status}`);

  // The API must refuse a request with no session. Anything but 200 counts as refused,
  // and a 500 counts as a failure.
  const me = await fetch(new URL('/v1/me', t.base), { redirect: 'manual' });
  check(
    `${t.name} /v1/me refuses a visitor with no session`,
    me.status !== 200 && me.status < 500,
    `HTTP ${me.status}`,
  );

  // Unknown routes are not found, not an internal error.
  const missing = await fetch(new URL('/v1/does-not-exist', t.base), { redirect: 'manual' });
  check(`${t.name} unknown route is 404`, missing.status === 404, `HTTP ${missing.status}`);
}

if (failures.length > 0) {
  console.error(`${failures.length} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log('all smoke checks passed');
}
