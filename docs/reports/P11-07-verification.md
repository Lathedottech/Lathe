# P11-07 report: cross-tenant check against the deployed URLs

Author: Person B (fullstack), working as the verification role for this task.
Branch: `task/P11-07-cross-tenant`, from `origin/main` at `bd1ab26`.

## 1. Objective completed

**Completed for the two apps that hold tenant data** (`support-desk` and `team-operations`), against their live URLs. Not covered: the routes that the tenant contract does not declare, and the `workspace` app.

## 2. Files created or modified

- `tests/e2e/deployed/cross-tenant.ts` (new): reads each app's tenant contract (`apps/<app>/src/tenant-contract.ts`) and runs the checks below.
- `docs/reports/P11-07-verification.md` (this file).

## 3. Technical decisions

- **Read the routes from the contract,** not from a hand-written list. Rejected: a fixed list of URLs, which would drift from the code.
- **Both orgs use the seeded owner accounts** (`owner@<app>-org-a.test` and `owner@<app>-org-b.test`). The password comes only from `LATHE_TEST_PASSWORD` in the shell. The script never writes it to a file or prints it.
- **Select the org through `/v1/me`,** then `POST /v1/session/active-org` with the membership id. The script finds the membership by its org id, because the endpoint takes a membership id, not an org id.
- **Test records are real rows in the live databases.** Each run creates one ticket (Support Desk) or one team (Team Operations) in org A. Rejected: cleaning them up, because the API has no delete for these records in the contract. They are demo data in demo orgs.
- **Unauthenticated check uses a UUID that exists in no org.** The auth check runs before the lookup, so the expected answer is 401 in every case.

## 4. Tests executed

Run in PowerShell, with the demo password typed into the shell:

```
$env:LATHE_TEST_PASSWORD = '<demo password>'
cmd /c "C:\Users\Bg\p11-03\apps\support-desk\node_modules\.bin\tsx.cmd C:\Users\Bg\p11-07\tests\e2e\deployed\cross-tenant.ts"
```

Before the run, without a password, the script stopped with exit code 2 and no network call.

Checks in the repository:

```
pnpm exec prettier --write tests/e2e/deployed/cross-tenant.ts   exit 0
pnpm lint                                                        exit 0
```

## 5. Results

Live run, against `https://lathe-demo-support-desk.vercel.app` and `https://lathe-demo-team-operations.vercel.app`:

```
== support-desk at https://lathe-demo-support-desk.vercel.app
PASS support-desk no session POST /v1/tickets (HTTP 401)
PASS support-desk no session GET /v1/tickets/:id (HTTP 401)
PASS support-desk no session GET /v1/tickets (HTTP 401)
PASS support-desk no session PATCH /v1/tickets/:id (HTTP 401)
PASS support-desk no session GET /v1/tickets/:id/comments (HTTP 401)
PASS support-desk org A and org B sign in and select their org (active-org HTTP 200, 200)
PASS support-desk org A creates a record via tickets.create (HTTP 201)
PASS support-desk org A reads its own record (HTTP 200)
PASS support-desk org B opening org A record gets 404 (HTTP 404)
PASS support-desk org A list contains the record (HTTP 200)
PASS support-desk org B list does not contain the record (HTTP 200)
== team-operations at https://lathe-demo-team-operations.vercel.app
PASS team-operations no session POST /v1/teams (HTTP 401)
PASS team-operations no session GET /v1/teams/:teamId (HTTP 401)
PASS team-operations no session GET /v1/teams (HTTP 401)
PASS team-operations org A and org B sign in and select their org (active-org HTTP 200, 200)
PASS team-operations org A creates a record via teams.create (HTTP 201)
PASS team-operations org A reads its own record (HTTP 200)
PASS team-operations org B opening org A record gets 404 (HTTP 404)
PASS team-operations org A list contains the record (HTTP 200)
PASS team-operations org B list does not contain the record (HTTP 200)
all cross-tenant checks passed
```

## 6. Remaining issues

- **Undeclared routes are not checked.** The contract lists `POST /v1/tickets/:id/assign` and `POST /v1/tickets/:id/comments` as undeclared (`UNDECLARED_ROUTES`). Ticket comments are checked only by the app's integration tests, not on the live site.
- **The check does not cover the `workspace` app.** It has no tenant contract in the apps list, and its app pages need the Engine.
- **The team-operations no-session check covers 3 routes**, because that is what its contract declares. Its other routes, such as scope and member routes, are not checked here.
- **Test rows remain in the live databases** (one ticket in Support Desk, one team in Team Operations, per run).
- **One run only.** Repeat it after any redeploy.

## 7. Dependencies or blockers

- The demo password in the shell (`LATHE_TEST_PASSWORD`).
- A review of the undeclared routes by `security` before the judges' review.

## 8. Recommended next task

Add the two undeclared ticket routes and the scope and member routes to the check. Then repeat the run after the last deploy, and attach its output to the final P11-09 pass.
