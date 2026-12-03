# ADR 0008: MVP verification gate set and the KB Tenant-Scope Regression

- Status: Accepted (human approval by A, Dec 3, 2026, in the review of "Option 2")
- Context task: P5-07 (real end-to-end demo run)

## Context

`lathe-verify` runs real code for three gates: protected paths, static and tests. Tenant
isolation, RBAC and properties are built and tested on fixtures but need the app launcher
(P2-08) to run against a live app; it is not built. Security is in review (PR #49) and
`pnpm audit` needs network, which the verifier does not have. Placeholders reported `error`,
so no real verification could ever pass.

The demo fault `drop-tenant-filter` removes the application-level `orgId` filter. Postgres RLS
still hides other organizations' rows, so an HTTP attack sees no leak: nothing for a black-box
gate to catch.

## Decision

1. C3 v1.4 adds the gate status `deferred`: never run, never a pass, no findings, summary
   starting with "Deferred:". The trusted policy `packages/verification-harness/policies/
   deferred-gates.json` lists the deferred gates with a reason. Protected paths, static and
   tests can never be deferred.
2. The tests gate runs a human-owned module regression step per app (`static-tests.json`,
   `regression`). For Support Desk it is the **KB Tenant-Scope Regression**:
   `apps/support-desk/verification/kb-tenant-scope/` with `vitest.kb-scope.config.ts`. The
   builder may write only `apps/support-desk/src/kb`, so it cannot change it.
3. The harness, with the verifier's ephemeral superuser, creates an owner role, a non-owner app
   role (NOBYPASSRLS) and two throwaway databases. The suite's global setup migrates and seeds
   both as owner, turns RLS off in the scratch database only, and removes the owner
   credentials before any test file runs. Tests use the app role only.
4. Checks: coverage (every exported KB action is in the manifest with its permission, and the
   reverse), RLS enabled and forced with a working policy (main database), and every KB action
   scoped to the caller's org with RLS off (scratch database).

## Consequences

- The demo claim is: "We removed the application-level tenant filter. PostgreSQL RLS still
  protected the data, but Lathe's independent regression test caught the missing filter."
  It is not "org B read org A's data".
- The HTTP tenant-isolation, RBAC, properties and security gates are reported as Deferred in
  every report, the Workspace and the README until P2-08 and PR #49 land.
- Accepted risk: the KB code is imported by the test it is checked by, so hostile code could try
  to detect the test. Mitigations: RLS in production, protected test location, human review of
  the draft pull request.

## Offline proof (Dec 3, commit cd94929, stored patch of run df36f76c)

| Case | Overall | Finding |
|---|---|---|
| Faulted, run 1 | failed (result hash 547f5de9…) | `listArticles as org a returned an org b article` |
| Faulted, run 2 | failed (547f5de9…, identical) | same |
| Filter restored | passed (94f611e2…) | 94 unit tests and 11 KB checks passed; 4 gates deferred |