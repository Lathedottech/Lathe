# P11-03 report: deploy artifacts and prod-like local run

Author: Person B (fullstack), working as the devops role for this task. A said yes to start in chat.
Branch: `task/P11-03-deploy-artifacts`, from `origin/main` at `bd1ab26`.

## 1. Objective completed

**Partially completed.** The local prod-like run and its checks are done. The Vercel and Neon config is not written, because the hosting decision (D13) is not confirmed by A. P11-06 (deploy) is not started.

## 2. Files created or modified

Created (untracked, not committed):
- `infra/deploy/.env.example`: variable names only, no values.
- `infra/deploy/local-prod.ps1`: starts Postgres from `infra/docker-compose.yml`, then for each app runs `db:create`, `migrate` (owner role), `seed` (app role), `build`, and starts `next start`.
- `infra/deploy/verify-app-role.sql`: checks the app role is not a superuser, has no `BYPASSRLS`, owns no tables, and that every tenant table (a table with an `org_id` column) has RLS enabled and forced.
- `tests/e2e/deploy-smoke/smoke.mjs`: checks the auth route answers, `/v1/me` refuses a visitor with no session, and an unknown route returns 404.
- `docs/reports/P11-03-devops.md` (this file).

Modified: none in `apps/`, `packages/` or `services/`.

## 3. Technical decisions

- **Local stack only.** Rejected: writing Vercel and Neon config now. The hosting decision (D13) is not confirmed, so the config could be wrong.
- **Reuse `infra/docker-compose.yml`** for Postgres. Rejected: a new compose file. The existing file already creates the owner and the non-owner app role without `BYPASSRLS`.
- **Use each app's own scripts** (`db:create`, `migrate`, `seed`). Rejected: new migration code. The app scripts already use the owner role for migrations and the app role for seeds.
- **`db:create` uses the Postgres superuser, local only.** The app code says a deployment creates the database outside the app. The local stack is the only place this script runs.
- **Launch with `cmd.exe /c pnpm ...`.** Rejected: `Start-Process pnpm`. On Windows `pnpm` is a `.ps1` shim, and `Start-Process` cannot run it (this failed on the first run).
- **Secrets are random values generated for each run and held only in the shell.** Nothing is written to disk. The `.env.example` has names only.
- **The SQL role check looks only at tables with an `org_id` column.** Rejected: checking every table. The first version flagged the six Better Auth tables (`users`, `sessions`, `accounts`, `verifications`, `rate_limits`, `schema_migrations`), which are global and not tenant tables.

## 4. Tests executed

Run from `C:\Users\Bg\p11-03`:

```
powershell -File infra/deploy/local-prod.ps1      # with the env variables set in the shell
node tests/e2e/deploy-smoke/smoke.mjs
Get-Content infra/deploy/verify-app-role.sql -Raw |
  docker exec -i lathe-p11-local-postgres-1 psql -U lathe_super -d <db> -v app_role=lathe_app -f -
pnpm exec prettier --check tests/e2e/deploy-smoke/smoke.mjs
```

## 5. Results

- `local-prod.ps1` (final run): exit 0. Both apps built, both started (`started support-desk on http://localhost:3101`, `started team-operations on http://localhost:3102`).
- Smoke script: `all smoke checks passed`, exit 0.

```
PASS support-desk auth get-session answers (HTTP 200)
PASS support-desk /v1/me refuses a visitor with no session (HTTP 401)
PASS support-desk unknown route is 404 (HTTP 404)
PASS team-operations auth get-session answers (HTTP 200)
PASS team-operations /v1/me refuses a visitor with no session (HTTP 401)
PASS team-operations unknown route is 404 (HTTP 404)
```

- App-role check, `lathe_p11_support_desk`: role `lathe_app` has `rolsuper = f`, `rolbypassrls = f`; tables owned by the app role = 0; tenant tables = 8; tenant tables without RLS enforced = 0 rows.
- App-role check, `lathe_p11_team_operations`: role `lathe_app` has `rolsuper = f`, `rolbypassrls = f`; tables owned by the app role = 0; tenant tables = 9; tenant tables without RLS enforced = 0 rows.
- Prettier: fixed one formatting issue in `smoke.mjs`; the check now passes.

Earlier failed attempts, for the record:
- First `local-prod.ps1` run stopped at `docker compose up` because `$ErrorActionPreference = 'Stop'` turned Docker's progress output into an error. Fixed by checking exit codes instead.
- Second run started only `team-operations`, because `Start-Process pnpm` failed for `support-desk` and the script still printed "started". Fixed by using `cmd.exe` and checking the process ID.
- The first SQL check listed six auth tables as failing. Fixed by limiting the check to tenant tables.

## 6. Remaining issues

- **Vercel and Neon config is not written.** Needs A's confirmation of D13.
- **Production Neon role setup is not done.** The production non-owner role must be created on Neon and checked with `verify-app-role.sql`.
- **Production smoke is not run.** It belongs to P11-06 and P11-07.
- **The local stack uses random secrets that are not stored.** Re-running it needs new values, and the database must be reset (`down -v`) first.
- **Port 5432 was in use on the machine,** so the stack runs on 5545.
- **The local smoke check covers only the auth route and the API refusal.** It does not run a real sign-in. The Playwright specs were not run for this task.

## 7. Dependencies or blockers

- A confirms D13 (Vercel and Neon) in writing.
- A approves P11-06 (the deploy) before anything is deployed.
- Vercel and Neon accounts, created by the team with the team email. No credentials in the repo or in chat.

## 8. Recommended next task

P11-06 after A approves D13 and the deploy: write the Vercel and Neon config under `infra/deploy/`, create the Neon app role with `verify-app-role.sql`, and run `smoke.mjs` against the deployed URLs.

## Addendum: POSTGRES_SSL (approved by A, with conditions)

A approved the change with these conditions. Each one is met:

- **Off by default.** POSTGRES_SSL is an enum, disable | require, default disable. Without it, every client connects exactly as before.
- **Verification stays on.** equire gives ssl: { rejectUnauthorized: true }. Nothing sets ejectUnauthorized: false.
- **One helper.** pgSslOption() in packages/application-foundation/src/db/ssl.ts, exported from the package index. The four clients per app (deps.ts, migrate.ts, seed.ts, create-db.ts) spread its result into their pg options.
- **Template updated.** The same change is in 	emplates/app-starter.
- **Deploy config.** POSTGRES_SSL (name only) added to infra/deploy/.env.example and to the root .env.example. Set it to equire in Vercel.

Files changed: packages/application-foundation/src/db/ssl.ts (new), ssl.test.ts (new), src/index.ts; pps/*/src/server/env.ts, env.test.ts (new), deps.ts; pps/*/scripts/migrate.ts, seed.ts, create-db.ts; the same in 	emplates/app-starter; .env.example, infra/deploy/.env.example.

### Real command output

```
pnpm exec prettier --write (changed files)   exit 0
pnpm typecheck                               exit 0
pnpm lint                                    exit 0  (no dependency violations)
pnpm format:check                            exit 0  (All matched files use Prettier code style!)
pnpm test                                    exit 0
  Test Files  85 passed (85)
  Tests  1275 passed | 5 skipped (1280)
pnpm --dir apps/support-desk run db:create          exit 0  (database created)
pnpm --dir apps/team-operations run db:create       exit 0
pnpm --dir apps/support-desk run test:integration   exit 0
  Test Files  1 passed (1)   Tests  33 passed (33)
pnpm --dir apps/team-operations run test:integration exit 0
  Test Files  1 passed (1)   Tests  25 passed (25)
pnpm --dir templates/app-starter run test:integration exit 0
  Test Files  1 passed (1)   Tests  15 passed (15)
```

The integration runs used the local Postgres 16 container (infra/docker-compose.yml, port 5545), with random passwords that existed only in the shell session, and the owner role for migrations.

Not verified here: a real TLS connection to Neon. The local container does not use SSL. The first Neon connection with POSTGRES_SSL=require is the check that remains.

## Addendum 2: deploy to Neon and Vercel

Status: the two apps are deployed and verified. The Vercel and Neon setup is recorded below, with the real outputs. Secrets are not in this report.

### Neon

Commands and outputs (real):

- Roles: 
eon-roles.sql run through the Neon SQL Editor. Role creation and the grants ran without errors after GRANT lathe_owner TO neondb_owner;, which was needed for ALTER SCHEMA public OWNER.
- Role check, support_desk and 	eam_operations: lathe_app has olsuper = f and olbypassrls = f; tables owned by lathe_app = 0.
- Migrate, support_desk: migrations applied: 0001_initial.sql, 0002_tenancy_rls.sql, 0003_auth.sql, 0004_orgs.sql, 0005_scopes.sql, support-desk_0001_tickets.sql, support-desk_0002_sla.sql.
- Seed, support_desk: seeded 2 orgs and 8 principals.
- Migrate, 	eam_operations: migrations applied: 0001_initial.sql, 0002_tenancy_rls.sql, 0003_auth.sql, 0004_orgs.sql, 0005_scopes.sql, team-operations_0001_teams.sql.
- Seed, 	eam_operations: seeded 2 orgs and 12 principals.
- RLS on tenant tables (query in the SQL Editor): zero rows in both databases.

### Vercel

- Projects created with the CLI (Vercel CLI 68.6.0), in the team hammabgs-projects: lathe-demo-support-desk, lathe-demo-team-operations, lathe-demo-workspace. The existing project lms-client-main was not changed.
- No Git repository is connected to any of the three projects. The Vercel GitHub integration was not installed.
- Build command pnpm run build and install command cd ../.. && pnpm install --frozen-lockfile set on the two app projects.
- Production URLs: https://lathe-demo-support-desk.vercel.app and https://lathe-demo-team-operations.vercel.app.
- Environment variables (Production only): the names in infra/deploy/.env.example, with POSTGRES_SSL=require and the app role only. LATHE_APP_BASE_URL set to each app's URL after the first deploy.

Problems found during the deploy, and how they were fixed:
- Running \ercel --prod\ from the repository root deployed lathe-demo-workspace first, because the root was linked to that project. Fixed by relinking the root to the target project before each deploy.
- \ETIMEDOUT\ to \ .0.21.56:5432\ with the first \POSTGRES_HOST\ value. Fixed by re-entering \POSTGRES_HOST\ as the plain host name.
- \missing or invalid environment variables: POSTGRES_PORT\. Fixed by removing and re-adding \POSTGRES_PORT=5432\ for Production.
- \.gitignore\: the CLI's \.vercel\ folder is now ignored. Only that line was added. An earlier \.env*\ addition was removed, because the committed file already ignores \.env.*\ and makes an exception for \.env.example\.

### Checks on the live URLs

- Smoke check (\	ests/e2e/deploy-smoke/smoke.mjs\), \support-desk\ after the fixes: \PASS auth get-session (HTTP 200)\, \PASS /v1/me refuses (HTTP 401)\, \PASS unknown route (HTTP 404)\.
- Smoke check, \	eam-operations\: \PASS\ for the same six checks; output: \ll smoke checks passed\.
- Sign-in with the seeded owner accounts (\owner@<app>-org-a.test\): works on both sites, confirmed in the browser.
- Cross-tenant check (P11-07, \	ests/e2e/deployed/cross-tenant.ts\): all checks pass on both live URLs. See \P11-07-verification.md\.

### Open items

- **F-001 and F-005** (\docs/security/open-findings.md\): the app role can read \sessions\ and \ccounts\, and can delete \organizations\, through the default privileges in \
eon-roles.sql\. Not fixed yet. A has to accept the risk or we fix the grants.
- **\lathe-demo-workspace\** is live. It shows the full Workspace app, not only the landing page, and its app pages need the Engine, which is not deployed. Kept for now, per the team's decision. The plan allows only the landing page to be public.
- **Production URLs for the demo** are the only public entry points. No preview deployments.
- Status of P11-03 in the tasklist: **Reported**, pending A's review. It is not Done until A approves.
