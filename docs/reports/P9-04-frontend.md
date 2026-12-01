# P9-04 Factory project workspace: report (frontend)

Branch `task/P9-04-project-workspace`, from `origin/main` at `c2da5f9`. Owner: B (frontend). Reviewer: architect.

## 1. Objective completed

**Partially completed.** The project workspace UI is built and passes its tests against the
Engine **fixture** (`apps/workspace/e2e/fake-engine.mjs`). It has **not** been run against the real
Engine, so P9-04 is not Done. The run against the real Engine needs the composition root (#53,
P5-08, still in review) and a real planner (P5-01 is merged but tested with fakes only).

What exists:

- `/projects`: create a project (shown only with `projects.create`).
- `/projects/:projectId`: repository, specifications table, submit-specification form, runs table
  (state, mode, "n of 3" repair attempts, the "injected by Lathe" label on a demo fault, link to the
  plan), start-run form.
- `/projects/:projectId/specs/:specId`: specification text (plain text), content hash, Approve and
  Reject, and an edit form that submits the next version with `supersedes`.
- `/projects/:projectId/plans/:planId`: the task plan, its content hash, Approve and Reject, and a
  banner when the specification was replaced after the plan was made.

Not in this task: the live run view (P9-05) and verification and delivery (P9-06). A run row has no
link to a run page, because that page does not exist yet.

## 2. Files created or modified

Modified: `apps/workspace/e2e/fake-engine.mjs`, `apps/workspace/src/app/(app)/projects/page.tsx`,
`apps/workspace/src/app/(app)/projects/[projectId]/page.tsx`,
`apps/workspace/src/components/shell/browser-api.ts` (adds the optional `code` of an Engine error).

Created: `apps/workspace/src/app/(app)/projects/[projectId]/specs/[specId]/page.tsx`,
`apps/workspace/src/app/(app)/projects/[projectId]/plans/[planId]/page.tsx`,
`apps/workspace/src/components/project/{decision-panel,create-project-form,submit-spec-form,create-run-form}.tsx`,
`.../project/{index.ts,project.module.css,project.test.tsx}`,
`apps/workspace/src/lib/project-view.ts`, `apps/workspace/src/lib/project-view.test.ts`,
`apps/workspace/e2e/projects.spec.ts`, this report.

No contract (C1 to C4) changed. No file outside `apps/workspace` and this report changed.

## 3. Technical decisions

- **The decision sends the hash the page showed.** `DecisionPanel` receives `contentSha256` from the
  server-rendered page and posts exactly that. Rejected: re-reading the hash on click, which would let
  a change slip in between the human's reading and the decision.
- **Buttons are enabled from real signals only:** the `plans.approve` or `specs.approve` permission
  from `GET /v1/me`, the subject's status, and whether the specification was replaced. They are
  disabled with a visible reason otherwise. Rejected: hiding the buttons, because the task asks to
  show them disabled.
- **Separation of duties is not guessed in the UI.** C4 `Spec` has no submitter field, so the UI
  cannot know that the Engine will refuse. The page says the Engine refuses the submitter and shows
  the Engine's refusal text as is. Rejected: adding a submitter field (contract change) or hiding
  the buttons for a guessed user.
- **The decision panel stays on screen after a decision.** First version removed the spec panel when
  the status left `submitted`, which also removed the "Approval recorded." confirmation. The e2e
  caught it. Fixed by always rendering the panel and letting it explain why it is closed.
- **A plan or specification is reported as not found under the wrong project.** The page checks
  `spec.projectId` against the URL. Rejected: trusting the id in the URL.
- **Runs start only from approved specifications**, because the Engine refuses any other
  (`the spec is not approved`). The demo fault is offered only with the demo flag, as the Engine requires.
- **Forms post through the Workspace origin** with the existing `postJson`. No org id, role or
  verdict is ever sent (asserted in a unit test).
- **No new dependency.** Own CSS module with design tokens only (the no-raw-colors test passes).

## 4. Tests executed (exact commands, run in `C:\Users\Bg\p904`)

```
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm exec vitest --run apps/workspace/src/lib/project-view.test.ts apps/workspace/src/components/project/project.test.tsx
cd apps/workspace; pnpm exec playwright test
```

Not run: `pnpm test:integration` (no database code changed), any run against the real Engine
(see section 1), Playwright against `LATHE_E2E_ENGINE_URL`.

## 5. Test results

- `pnpm typecheck`: exit 0.
- `pnpm lint` (eslint and `check-import-boundaries.mjs`): exit 0, "no dependency violations found
  (476 modules)".
- `pnpm format:check`: exit 0.
- `pnpm test`: **68 files passed, 1105 passed, 5 skipped**, exit 0.
- New unit tests: 2 files, **33 passed** (16 view rules, 17 components).
- Mutation check: sending the wrong hash from `DecisionPanel` made exactly the 2 tests that assert
  the hash fail (33 tests, 2 failed, 31 passed). The change was reverted and the file re-checked.
- Playwright, desktop and tablet: **18 passed** (8 new, 10 existing shell tests), exit 0. The first
  run had 2 failures (the confirmation bug above, section 3). The second run is the one reported.

## 6. Remaining issues

- **Fixture, not Engine.** Every e2e result above is against `fake-engine.mjs`. The fixture copies
  the Engine's rules (permissions from `authz.ts`, separation of duties, `stale_approval`, "needs an
  approved spec"), but a copy can drift. Responses are validated against the C4 schemas, which
  catches shape drift only.
- **The fixture proposes a fixed plan at once** when a run starts. The real Engine creates the plan
  later, so a real run first has no plan and shows "Not planned yet". That state is built but is
  only unit-visible through the type, not exercised end to end.
- **Spec rejection.** The Engine records a rejected spec without changing its status (as read in
  `memory-store.ts`), so the buttons stay available after a rejection. The UI follows the Engine.
- **No pagination UI.** Lists request 100 items. A project with more shows the first 100.
- **The "stale approval" path** is covered by a unit test with a stubbed 409. It is not covered in
  the browser, because it needs a change between page load and click.
- **The decisive human check is not done:** a person has not clicked through this on a real Engine.

## 7. Dependencies or blockers

Ready to build on: P9-02 (merged), P3-04 (merged), P5-01 (merged).
Needed before this task can be called Done: the real-Engine Playwright run, which needs #53 (P5-08).
P9-05 needs P5-03 and P5-04 (#44, #45) and the run event stream against the real Engine.

## 8. Recommended next task

P9-05 (live run), built against the same fixture and replaced by a real run when #53 lands. First
step there: confirm the SSE event shapes against `RunEvent` in `packages/shared-contracts/src/api.ts`.
