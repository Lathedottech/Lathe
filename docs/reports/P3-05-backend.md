# P3-05 backend report: remaining C4 read routes

## 1. Objective completed
P3-05, completed: the eight C4 routes that P3-04 left out, which back the run screens P9-04 to P9-06.

## 2. Files created or modified
- `services/factory-engine/src/api/server.ts`: eight routes; user-level route wiring; `session.*` accepted by the startup permission check.
- `services/factory-engine/src/api/store.ts`: six read methods added to the `EngineApiStore` port.
- `services/factory-engine/src/api/memory-store.ts`: in-memory implementation and test seeders.
- `services/factory-engine/src/api/executor.ts`: `registerUser` (foundation `defineUserAction`), `UserRouteContext`.
- `services/factory-engine/src/api/test-executor.ts`: `registerUser` for tests.
- `services/factory-engine/src/api/api.test.ts`: the "not implemented" list is now an assertion that every C4 route is implemented.
- `services/factory-engine/src/api/run-routes.test.ts`: new, 38 tests.

## 3. Technical decisions
- `getMe` and `setActiveOrg` use `defineUserAction` (`session.read`, `session.update`), because they need no active org. Rejected: forcing them through the org action, which would deny a user with no org selected.
- Reads go through new methods on the `EngineApiStore` port. Rejected: reading `PgEvidenceLog` or `PgPatchStore` directly. Neither exists on `main`, and there is no Postgres `EngineApiStore` yet (P5-08), so only the port and the in-memory store are implemented here.
- `getPatch` redacts `patch.diff` with `redactString`. `patch.sha256` stays the hash of the stored canonical patch, so it can differ from a hash of the redacted diff.
- `listEvidence` redacts each `summary` the same way.
- `getOverview` returns only counts: projects, runs in BUILDING, VERIFYING or REPAIRING, pending approvals (submitted specs, proposed plans, runs AWAITING_APPROVAL), reports with overall passed or failed (errors are not counted), and the 20 most recent runs.
- `listAgents` returns `AgentProfileInfo[]` as C4 defines it. C4 has no session field, so no sessions are returned. The list is empty when no profile is configured.
- `getPatch` attempt outside 0 to 3 and a malformed run id are 404, the same as an unknown run.

## 4. Tests executed
- `pnpm exec vitest run services/factory-engine/src/api`
- `pnpm --filter @lathe/factory-engine typecheck`
- `pnpm exec eslint services/factory-engine/src/api`
- `pnpm exec prettier --check services/factory-engine/src/api`

## 5. Test results
Vitest: 2 files, 78 tests passed (exit 0). Typecheck, eslint and prettier: exit 0. Per route: happy path, 401, 403 for a role without the permission (audited), 404 for another org's run (identical to an unknown run), and 400 for a client-supplied org id. `setActiveOrg` also tests 404 for a foreign membership, 400 for an org id in the body, and the cross-origin refusal.

## 6. Remaining issues
- No Postgres `EngineApiStore` exists. These routes run against the in-memory store only until the composition root (P5-08) adds one with RLS.
- `getMe` reads name and email from `users` in the foundation executor. That path has no Postgres integration test here.
- `getMe` and `setActiveOrg` have no 403 case: `session.*` permissions are held by every signed-in user by design.
- Integration tests against real Postgres were not run (not part of the requested commands).

## 7. Dependencies or blockers
None. No contract was changed.

## 8. Recommended next task
P5-08 (Postgres `EngineApiStore` and composition root), then P9-04 to P9-06 consume these routes.
