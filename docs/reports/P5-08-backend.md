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
