/**
 * One-shot demo setup (run by setup.ps1). Migrates as the owner role, then seeds one org,
 * three operator users and the "Support Desk" project as the non-owner app role (RLS stays on).
 * Idempotent: the org id is kept in the state file named by LATHE_DEMO_STATE.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { createAuth, parseOrgId, seedDemo, withTenant } from '@lathe/application-foundation';
import { migrateEngineDatabase } from '../../src/db/migrations.js';
import { projects } from '../../src/db/schema.js';

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`missing environment variable ${name}`);
  return value;
}

const conn = {
  host: process.env['POSTGRES_HOST'] ?? '127.0.0.1',
  port: Number(process.env['POSTGRES_PORT'] ?? '5432'),
  database: need('POSTGRES_DB'),
};
const origin = new URL(process.env['LATHE_ENGINE_PUBLIC_ORIGIN'] ?? 'http://localhost:3000').origin;
const statePath = need('LATHE_DEMO_STATE');
const password = need('LATHE_DEMO_PASSWORD');
const APP_ROLE = need('LATHE_DB_APP_ROLE');

const DEMO_USERS = [
  { name: 'Demo Submitter', email: 'submitter@demo.test', role: 'operator' },
  { name: 'Demo Plan Approver', email: 'plan-approver@demo.test', role: 'approver' },
  { name: 'Demo Delivery Approver', email: 'delivery-approver@demo.test', role: 'approver' },
] as const;

const owner = new pg.Client({
  ...conn,
  user: need('LATHE_DB_OWNER_ROLE'),
  password: need('LATHE_DB_OWNER_PASSWORD'),
});
await owner.connect();
try {
  const applied = await migrateEngineDatabase(owner, APP_ROLE);
  console.log(`migrations applied: ${applied.length > 0 ? applied.join(', ') : 'none pending'}`);
} finally {
  await owner.end();
}

// Seeding runs as the owner role: the app role has no INSERT on organizations or users. FORCE RLS still applies to the owner.
const pool = new pg.Pool({
  ...conn,
  user: need('LATHE_DB_OWNER_ROLE'),
  password: need('LATHE_DB_OWNER_PASSWORD'),
  max: 4,
});
try {
  const db = drizzle({ client: pool });
  let orgId: string;
  if (existsSync(statePath)) {
    orgId = (JSON.parse(readFileSync(statePath, 'utf8')) as { orgId: string }).orgId;
    console.log('demo org already seeded');
  } else {
    orgId = randomUUID();
    const auth = createAuth({
      db,
      secret: process.env['BETTER_AUTH_SECRET'] ?? randomUUID() + randomUUID(),
      baseURL: origin,
      trustedOrigins: [origin],
      allowSignUp: true,
    });
    await seedDemo(auth, db, {
      orgs: { demo: { id: orgId, name: 'Demo Org' } },
      users: DEMO_USERS.map((u) => ({
        name: u.name,
        email: u.email,
        memberOf: [{ org: 'demo', role: u.role }],
      })),
      password,
    });
    mkdirSync(path.dirname(statePath), { recursive: true });
    writeFileSync(statePath, JSON.stringify({ orgId }), 'utf8');
    console.log('seeded Demo Org and 3 users');
  }
  const id = parseOrgId(orgId);
  // One project per app built on the skeleton. Both point at this repository.
  const apps = [
    { name: 'Support Desk', slug: 'support-desk', targetApp: 'support-desk' },
    { name: 'Team Operations', slug: 'team-operations', targetApp: 'team-operations' },
  ] as const;
  for (const app of apps) {
    const created = await withTenant(db, id, async (tx) => {
      const where = and(eq(projects.orgId, id), eq(projects.slug, app.slug));
      const [found] = await tx.select({ id: projects.id }).from(projects).where(where);
      if (found) {
        await tx.update(projects).set({ repoOwner: 'Lathedottech', repoName: 'Lathe' }).where(where);
        return false;
      }
      await tx.insert(projects).values({
        orgId: id,
        name: app.name,
        slug: app.slug,
        targetApp: app.targetApp,
        repoOwner: 'Lathedottech',
        repoName: 'Lathe',
      });
      return true;
    });
    console.log(created ? `created project ${app.name}` : `project ${app.name} already exists`);
  }
  console.log(`LATHE_DEMO_ORG_ID=${orgId}`);
} finally {
  await pool.end();
}
