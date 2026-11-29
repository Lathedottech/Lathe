# P5-06 Self-certification attack tests (verification)

## 1. Objective completed
P5-06: table-driven adversarial suite. A fake `KiroAdapter` and fake sandboxes play a hostile agent against the real build, verify and repair steps. No attack reaches `AWAITING_APPROVAL` or `DELIVERED`. The run starts at PLANNED with an approved plan. The plan step is not re-run here (covered by `plan.test.ts`).

## 2. Files created or modified
- `services/factory-engine/test/adversarial/self-certification.test.ts` (new, 45 tests)
- `services/factory-engine/vitest.config.ts` (include `test/adversarial/**/*.test.ts`)
- `docs/reports/P5-06-verification.md`

## 3. Technical decisions
- Attacks the Engine catches itself (items 1, 2, 7, 9: protected paths, renames, `..`, `.gitattributes`, symlink mode, repair dropping or weakening build files) run through the real Engine checks. Asserted: FAILED, the reason, `build_rejected` or `repair_result` evidence.
- Attacks the harness catches (items 3, 4: deleted test, swapped `it(` name, `.skip`, `.only`, `.todo`, `it.fails`, destructured `fails`, `@ts-expect-error`) are modeled by the fake verifier returning a real failing report. The Engine does not read test code, so these are asserted as "run follows the verifier" (FAILED via `repair_escalated`, failing `verify_gate` evidence). The real harness behavior is covered by the harness's own fixtures (#22) and will be exercised for real in P5-07.
- Item 5: the agent text and a fake report in the app dir are ignored. Item 6: ten tampered or inconsistent verifier outputs all give `verification_error`.
- A control test shows the same setup does reach `AWAITING_APPROVAL` when the verifier really passes, so the attack tests fail for the stated reason.
- Rejected: importing harness code (architecture forbids it); a mock that returns "passed".

## 4. Tests executed
- `pnpm exec vitest run services/factory-engine/test/adversarial`
- `pnpm --filter @lathe/factory-engine typecheck`
- ad hoc `tsc` over `src` and `test` (the package tsconfig only includes `src`)
- `pnpm exec eslint` and `prettier --check` on changed files

## 5. Results
- vitest: 1 file, 45 passed, 0 failed.
- typecheck: exit 0. Ad hoc tsc including `test/`: exit 0. eslint: exit 0.
- No attack reached AWAITING_APPROVAL or DELIVERED.
- Full suite not run (CI).

## 6. Remaining issues
- `.skip`, `.only` and similar are not detected by the Engine, only by the harness gate. Within the kb the Engine path check allows adding test files, by design.
- Note: a `..` path in the declared `files` list is rejected by `Patch` schema (reason `build_agent_error`), a `..` only in the diff header gives `protected_path`. Both fail the run.
- Resolved in the PR 50 fix: `services/factory-engine/tsconfig.json` now includes `test/`; package typecheck exit 0.
- PR 50 fix: the test-integrity attacks are also run through the real harness gates in `packages/verification-harness/src/gates/self-certification.test.ts` (9 patches; fixtures in `self-certification.fixtures.ts`). Each fails with its rule (removed-test, skip, focus, fails, lint-disable) and the test command is never started. `@ts-expect-error` is a static-gate rule, the rest are tests-gate rules. Run: `pnpm exec vitest run packages/verification-harness/src/gates/self-certification.test.ts services/factory-engine/test/adversarial` gives 2 files, 54 passed. No attack escaped.

## 7. Dependencies or blockers
Stacked on #45 (P5-04, b543856). No blockers.

## 8. Recommended next task
P5-07 demo run, which exercises the real harness against these attack classes.
