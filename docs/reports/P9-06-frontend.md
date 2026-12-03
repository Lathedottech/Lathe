# P9-06 Verification and delivery interface: report (frontend)

Branch `task/P9-06-verification-delivery`, stacked on `task/P9-05-live-run` (commit `f59b39d`),
which is stacked on `task/P9-04-lathe-copy`. Owner: B (frontend). Reviewers: security and architect.

## 1. Objective completed

**Partially completed. The delivery approval is not built, and that is the demo's last step.**

Built and tested against the Engine **fixture** (`apps/workspace/e2e/fake-engine.mjs`), not the
real Engine:

- `/verification/:runId`: key results (tenant isolation, role permissions, security) of the latest
  report, one card per verification with all seven gates, findings, commit, harness and policy
  hashes, and the result hash with a recomputed check; the evidence entries with a chain check;
  every build and repair patch as a text diff with its hash checked.
- `/deliveries/:runId`: what was verified, the draft pull request (branch, number, link, checks),
  and an honest "No delivery yet" per run state.
- "injected by Lathe" shown on the report of a demo fault and on the run.
- No merge or deploy action anywhere. Pull request links are shown only for `https:` addresses.

**Not built: the delivery approval.** C4 gives the UI no way to see the content hash that
`decideDelivery` requires. The Engine compares the posted `contentSha256` with a hash it keeps in
its store (`getDeliveryContentHash`), and no response exposes it. Nothing in the code or the docs
says what it hashes. A guessed hash is always refused, and showing a hash the person did not see
would make the approval look bound to content it is not bound to. The page says approval is not
available and why. Handoff to architect: `docs/handoffs/frontend-to-architect-delivery-content-hash.md`
(requested, not acknowledged).

Also not built: security findings from a source other than the report's `security` gate
(C4 has none), the screens' index pages (`/verification`, `/deliveries` stay pointers to a run,
there is no cross-project run list), and the ghost guide (P9-09).

## 2. Files created or modified

Created: `apps/workspace/src/lib/{evidence-view,collect-pages,gate-labels}.ts` and tests
`evidence-view.test.ts`, `collect-pages.test.ts`, `no-merge-or-deploy.test.ts`;
`apps/workspace/src/components/verification/{sections.tsx,verification.module.css,index.ts}`;
`apps/workspace/src/app/(app)/verification/[runId]/page.tsx`;
`apps/workspace/src/app/(app)/deliveries/[runId]/page.tsx`; `apps/workspace/e2e/verification.spec.ts`;
`docs/handoffs/frontend-to-architect-delivery-content-hash.md`; this report.

Modified: `apps/workspace/e2e/fake-engine.mjs` (reports, evidence, patches, delivery),
`apps/workspace/src/components/run/run-live.tsx` (uses the shared gate labels),
`apps/workspace/src/app/(app)/runs/[runId]/page.tsx` (links to the two screens).

No contract (C1 to C4) changed. Nothing outside `apps/workspace` and `docs` changed.

## 3. Technical decisions

- **Recompute only what C2 and C3 let anyone recompute.** A report's `resultHash` is rebuilt from
  commit, harness, policy and gate statuses with the C3 preimage, and a patch's `sha256` from its
  diff. Cross-checked once against the harness's own `resultHash()` on a failing report: both gave
  `e787fe7b…03b6` (one-off script, not committed). Rejected: showing the Engine's hash as proof.
- **The evidence check is a link check, and the page says so.** C4 does not carry an entry's
  content, so the UI cannot recompute an entry's own hash. It checks the run id, a `seq` of 0, 1, 2
  with no repeat or hole, a first entry with no predecessor, and that each `prevSha256` is the
  previous entry's `sha256`. A test records the limit: an edit to the last entry alone is invisible
  here. The Engine's chain check is the authority, and the page says that too.
- **Each section has its own error state.** A role without `evidence.read` still sees the reports.
- **Reports are ordered by `startedAt`.** The Engine returns an array with no attempt field.
- **A link from the Engine is data.** `safeHttpsUrl` allows only plain `https:` addresses
  (`javascript:`, `data:`, `http:` and credentials in the URL are refused).
- **Lists are read to the end, bounded.** `collectPages` follows cursors up to 10 pages, stops on a
  repeated cursor, and says when it cut the list.
- **No new dependency.** Web Crypto for sha256, own CSS with design tokens.
- **Rejected: building the approval against a derived hash.** See section 1.

## 4. Tests executed (exact commands, in `C:\Users\Bg\Lathe`)

```
pnpm lint
pnpm typecheck
pnpm format:check
pnpm test
cd apps/workspace; pnpm exec playwright test
```

Also: a two-case mutation check of the page wiring (`mutate-ui.ps1`, outside the repo).

Not run: `pnpm test:integration`, any run against the real Engine.

## 5. Test results

- `pnpm format:check`: exit 0. `pnpm lint` (eslint and import boundaries): exit 0, "no dependency
  violations found (503 modules)". `pnpm typecheck`: exit 0.
- `pnpm test`: **1188 passed, 5 skipped, exit 0 on the last run**. It was **not stable**: of 3 full
  runs, 2 failed on the same test, `scripts/import-boundaries/import-boundaries.test.mjs > passes on
  the repository itself`, with `Test timed out in 5000ms`. That test runs a cruise of the whole
  repository with the default 5 s limit and no explicit timeout. Alone it takes 2.7 s (3 runs: all
  passed), so under the load of the full parallel suite it sits close to the limit, and the repo
  grew with this work (501 to 503 modules cruised here). It is an assertion-free failure (a
  timeout, not a boundary violation), and `pnpm lint` ran the same check and found none. I did not
  touch it: `scripts/` is outside this task. See section 6.
- New unit tests for P9-06: 36 (28 evidence checks, 5 paging, 3 no-merge). Workspace total went
  from 201 to 237 passed.
- Mutation check of the page wiring, 2 injected bugs, run against the tampered-data browser test:
  chain banner forced to "linked" (caught: the test failed), hash checks forced to "match"
  (caught: the test failed). Both files were restored and re-checked clean.
- Playwright, desktop and tablet, final full run: **42 passed** (8 P9-04, 10 P9-05, 14 P9-06,
  10 shell), exit 0.
- Cross-check of the Workspace's recomputed `resultHash` against the harness's `resultHash()` on a
  failing report: identical (`e787fe7b75d188f1f506d6a6bb26bb2d6a3413d1c1cf288fad4cb585055d03b6`).

## 6. Remaining issues

- **The delivery approval is missing** (section 1). The demo step "human approves delivery" cannot
  be done in the Workspace until architect adds the hash to C4.
- **Fixture, not Engine.** Reports, evidence, patches and the delivery are generated from the same
  script as the live run, with real hashes, so the checks can really pass or fail. They are not
  Engine output. Shapes are validated against C4, which catches shape drift only.
- **"Tampered" is a fixture mode** (spec titled `[fixture:tampered]`). It proves the page flags
  altered data. It does not prove the Engine's evidence cannot be altered.
- **Only the first 10 evidence pages are read** (1000 entries). A longer chain shows a notice, and
  the check covers only what was read. The cut is unit-tested, not browser-tested.
- **Patch attempts are read for `0` to `repairAttempts`.** An attempt the Engine does not know is
  skipped, not shown as empty.
- **A flaky test outside this task** (section 5): `import-boundaries.test.mjs` timed out in 2 of 3
  full `pnpm test` runs. It needs an explicit timeout sized for a whole-repo cruise, set by the
  owner of `scripts/` as its own change. No assertion should be weakened.
- **Reviewers `security` and `architect` have not reviewed this.** It touches the human approval,
  so `security` must sign off before merge.

## 7. Dependencies or blockers

- Architect: the delivery content hash in C4 (handoff above). Blocks the approval and P5-07 step 7.
- P8-01 (#47) for a real draft pull request, P5-03 and P5-04 (#44, #45) for real reports, and #53
  (P5-08) for a runnable Engine, before any of this can be called Done.
- Stacked on P9-04 and P9-05, which are not merged.

## 8. Recommended next task

Resolve the delivery hash with architect, then add the approval card to `/deliveries/:runId`: it
reuses `DecisionPanel`, which already shows the hash and sends exactly what it showed. After that,
the real-Engine run of P9-04, P9-05 and P9-06 together once #53 lands, then the ghost guide (P9-09).
