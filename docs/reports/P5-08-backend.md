# P5-08 backend report: end-to-end fake run

## 1. Objective completed
P5-08, end-to-end test through `createEngine(config, overrides)`: completed against fakes. Real providers (real Kiro, Docker sandbox, `lathe-verify`, GitHub) are pending and not exercised.

## 2. Files created or modified
- `services/factory-engine/test/e2e/fake-run.integration.test.ts` (new test, 2 cases)
- `services/factory-engine/src/db/stores/pipeline-stores.ts` (bug fix in `PgApprovals.check`)
- `docs/reports/P5-08-backend.md`

## 3. Technical decisions
- Fake ACP agents (planner, builder, repair), fake sandbox, fake verifier and fake GitHub client are injected through overrides. Postgres is real, accessed as the non-owner `lathe_app` role. Rejected: mocking the DB or `withTenant`.
- The fake verifier fails the `tenant-isolation` gate when the patch lacks the tenant filter line, and marks later gates `not_run`. Rejected: a fixed canned failure, which would not prove the repair changed the outcome.
- Separate users: U1 submits the spec, U2 approves the plan, U3 approves delivery.

## 4. Tests executed
- `pnpm exec vitest run --config vitest.integration.config.ts test/e2e` in `services/factory-engine`, with DB `lathe_p508c`
- `pnpm typecheck` (factory-engine), eslint and prettier on the changed files

## 5. Results
- E2E: 1 file, 2 tests passed, exit 0.
- typecheck exit 0, eslint no output (clean), prettier "All matched files use Prettier code style".
- Asserted: evidence chain verifies, `fault_injected` labeled "injected by Lathe", binding hash stored and equal to the approved hash, one repair attempt, verify results `failed` then `passed`, DELIVERED with PR URL, agent sandboxes all destroyed. Negatives: spec author approving own plan gives 403, run starter approving delivery gives 403, fault on a non-demo run is refused with no run created.

## 6. Remaining issues
- Fakes only. The fake verifier does not run the real harness.
- Bug fixed: `PgApprovals.check` re-hashed the delivery binding hash, so a valid delivery approval never matched. It now compares the stored binding hash directly.

## 7. Dependencies or blockers
Real Kiro, Docker sandbox, `lathe-verify` and GitHub wiring (P5-07 real-provider run).

## 8. Recommended next task
Real-provider run of the same flow, labeled separately from the fake run.

## Addendum: answer to review of #53 (after merging origin/main, P5-04 and P3-05)

**Merges.** `origin/main` (conflict in `integrations/kiro/src/index.ts`: kept the `FakeAcpServer` export and every other export), `origin/task/P5-04-repair-loop` (conflict in `services/factory-engine/tsconfig.json`: kept `include: ["src", "test"]`, which covers `test/e2e`), `origin/task/P3-05-run-routes` (no conflict). `pnpm install --frozen-lockfile`: exit 0.

**Changes.**
- `src/log.ts`, `src/main.ts`: the Engine log passes every event through the P3-03 redactor (`redactValue`), then removes the exact values of `BETTER_AUTH_SECRET`, `LATHE_DB_APP_PASSWORD`, `LATHE_GITHUB_TOKEN` and `KIRO_API_KEY`. Test: `src/log.test.ts` "logs a pipeline event with none of the secrets it carries".
- `src/db/stores/pg-api-store.ts`: Postgres `listEvidence`, `getPatch`, `listVerificationReports`, `getDelivery`, `getOverview`, `listAgentProfiles`. `composition.ts` needs no edit: `DrivingApiStore` extends `PgEngineApiStore`, so the routes use them. Mapping notes:
  - Evidence entries expose a fixed summary derived from the kind, never the payload.
  - Attempt `n` is `run_patches.version = n + 1`.
  - A verification report is rebuilt from the `verify_gate` entries and the `verify_result` entry that follows them. `app` comes from the project's `targetApp`. `startedAt` and `finishedAt` are the evidence times of the first gate and the result. Findings are the redacted, truncated ones the evidence holds.
  - The delivery comes from `delivery_branch` and `delivery_pr` evidence. `checks` is always `unknown` because nothing records CI status.
  - `listAgentProfiles` returns `[]`: no profile source is configured in the composition root.
- Request transaction (#32): `PgEngineApiStore.in()` already uses `ctx.tx` when present and opens `withTenant` only when it is `null` (the SSE reads). The new read methods use the same helper. No change needed.

**Review items.**
1. Log redaction: done, see above.
2. Integration run: NOT RUN. Docker Desktop is not running on this machine (`failed to connect to the docker API ... dockerDesktopLinuxEngine`), so `lathe-fix-pg` and `lathe_p508e` could not be created. The new integration tests compile (tsc, eslint, prettier) but have never executed.
3. Double-hash fix: `stores.integration.test.ts` "PgApprovals (delivery) accepts a delivery approval bound to the binding hash and refuses a different hash" (new, not yet executed).
4. Negatives, already present in `test/e2e/fake-run.integration.test.ts`: self-approval 403 (plan and delivery) is asserted in "plan, build, injected fault caught, repair, fresh verify, second-person delivery"; the fault on a non-demo run is "refuses a fault on a non-demo run and creates no run" (expects 400, no run created).
5. Migration `1002_pipeline_stores.sql`, by reading it (not queried, no database): `run_patches` and `evidence_entries` have `ENABLE` and `FORCE ROW LEVEL SECURITY` with an `app_current_org_id()` policy, and `REVOKE UPDATE, DELETE ... FROM :"app_role"`. `audit_events` has the same revoke in foundation `0001_initial.sql` and FORCE RLS in `0002_tenancy_rls.sql`. The existing tests "is invisible from another org and append-only" expect SQLSTATE 42501 for both new tables. The live `pg_class` query is still to be run.
6. Package name: the package directory is `integrations/github` (as in architecture.md) and its npm name is `@lathe/github-delivery`. No move needed.

**Commands and results (this session).**
- `pnpm exec tsc --noEmit -p .` in `integrations/kiro`: exit 0.
- Same in `services/factory-engine`: exit 2, one error, in `test/adversarial/self-certification.test.ts(285,17)` (`VerifierHandle` lacks `killAll`, `harnessSha256`, `policySha256`). That path belongs to `verification`, it became part of the typecheck through the P5-04 `include: ["src", "test"]`, and I did not edit it. Needs a handoff to `verification`.
- `pnpm exec vitest run services/factory-engine/src integrations/kiro`: 27 files, 482 tests passed.
- eslint and `prettier --check` on the changed files: exit 0.
- Integration run (`vitest.integration.config.ts test/e2e src/db/stores`): not run, Docker is down.

## Integration evidence (fresh DB `lathe_p508i`, non-owner role `lathe_app`)

Command (cwd `services/factory-engine`, DB env from the local pg-env script, `POSTGRES_DB=lathe_p508i`):
`pnpm exec vitest run --config vitest.integration.config.ts`

Result: 8 test files passed, 60 tests passed, 0 failed, exit code 0.

Fixes in this round: the fake verifier handle in `test/adversarial/self-certification.test.ts` gained `killAll`, `harnessSha256`, `policySha256` and the report stdout line. In `src/db/stores/stores.integration.test.ts` the overview test now moves a run along DEFINED, PLANNED, BUILDING, VERIFYING, and the failed-report seed marks one gate failed so `overall: failed` is consistent. `pg-api-store.ts` was not changed (it inserts runs as DEFINED).

RLS and grant check on tables of migration 1002 (`run_patches`, `evidence_entries`) plus `audit_events`:

```
     relname      | rls | forced | app_update | app_delete
------------------+-----+--------+------------+------------
 audit_events     | t   | t      | f          | f
 evidence_entries | t   | t      | f          | f
 run_patches      | t   | t      | f          | f
(3 rows)
```
Query: `SELECT relname, relrowsecurity, relforcerowsecurity, has_table_privilege('lathe_app', oid, 'UPDATE'), has_table_privilege('lathe_app', oid, 'DELETE') FROM pg_class WHERE relname IN (...)`.
