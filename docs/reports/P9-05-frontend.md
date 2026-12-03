# P9-05 Live factory run experience: report (frontend)

Branch `task/P9-05-live-run`, stacked on `task/P9-04-lathe-copy` (commit `8171307`, P9-04).
Owner: B (frontend). Reviewer: architect.

## 1. Objective completed

**Partially completed.** The live run screen is built and passes its tests against the Engine
**fixture** (`apps/workspace/e2e/fake-engine.mjs`) and against a recorded-event fixture in unit
tests. It has **not** been run against the real Engine, so P9-05 is not Done.

Built: `/runs/:runId` with a connection line, the run state, the active agent, the repair counter
"n of 3", a timeline (Spec, Plan, Build, Verify, Repair, Verify again, Draft PR), one card per
verification attempt with the seven gates, a red failure card with the finding and the
"injected by Lathe" label, the agent output as plain text, and a final result. Runs in a project's
runs table now link to this page.

Not built:
- **P9-09 ghost guide** (Should). Not started.
- Evidence and approval events are accepted but not shown. They belong to P9-06.
- "Build logs" are the agent's output events only. C4 has no separate build-log event.
- "Task progress" per plan task is not shown. C4 events do not say which plan task the builder is on.
- `/runs` stays the existing pointer to Projects. There is no cross-project run list.

## 2. Files created or modified

Created: `apps/workspace/src/lib/run-view.ts`, `run-view.fixtures.ts`, `run-view.test.ts`,
`apps/workspace/src/components/run/{run-live.tsx,run-live.test.tsx,run.module.css,index.ts}`,
`apps/workspace/src/app/(app)/runs/[runId]/page.tsx`, `apps/workspace/e2e/{runs.spec.ts,helpers.ts}`,
this report.

Modified: `apps/workspace/e2e/fake-engine.mjs` (run route, event stream, scripted runs),
`apps/workspace/e2e/projects.spec.ts` (now uses `helpers.ts`), `apps/workspace/playwright.config.ts`
(`FAKE_ENGINE_DROP_ONCE`), `apps/workspace/src/app/(app)/projects/[projectId]/page.tsx` (run link).

No contract (C1 to C4) changed. Nothing outside `apps/workspace` and this report changed.

## 3. Technical decisions

- **The page is rebuilt from the stream, not from a saved state.** A reload or a reconnect replays
  the events from `seq` 0 or from the last one, and a pure reducer (`applyEvent`) builds the same
  view. Rejected: reading `GET /v1/runs/:id` for the state and merging it with events, which can
  disagree with the stream.
- **Contiguous `seq`, with a safe fallback.** The reducer ignores a repeated event, treats a skipped
  number as a gap, and the page then reconnects with `?after=<last seq>` instead of showing holes.
  If the Engine really has holes, the second attempt accepts them. C4 only says `seq` is monotonic.
- **Named SSE events.** The real Engine sends `event: <type>`, so the page listens to each
  `RunEvent` type. An `onmessage` handler would see nothing. Found by reading `server.ts`, not
  from the contract text.
- **The page closes its stream at a terminal state** (`DELIVERED`, `FAILED`, `CANCELLED`), because
  the Engine ends the stream there and a browser would reconnect forever. It also closes on unmount:
  the Engine allows 3 open streams per user (`SSE_MAX_PER_USER`).
- **An event that fails `RunEvent` is not shown** and a warning says how many were dropped (deny by
  default). Agent and gate text goes through `CodeBlock` or text nodes, never as HTML.
- **A stage is `done`, `active` or `failed` only because a state change or gate result says so.**
  A run that ends early marks later stages `skipped`, never `done`.
- **The label "injected by Lathe" on the red card requires a `fault_injected` event.** A real failure
  on a run with no fault is not labeled.
- **No new dependency.** Native `EventSource`, own CSS module with design tokens.

## 4. Tests executed (exact commands, in `C:\Users\Bg\Lathe`)

```
pnpm lint
pnpm exec vitest --run apps/workspace
cd apps/workspace; pnpm exec tsc -p tsconfig.json
cd apps/workspace; pnpm exec playwright test
```

Also: a 5-case mutation check of `run-live.tsx` (script `mutate-runlive.ps1`, outside the repo),
and a manual probe of the stream through the Workspace dev proxy.

Not run: `pnpm test:integration`, any run against the real Engine, the `next start` production
build under a real network (Playwright uses it, but against the fixture).

## 5. Test results

- `pnpm format:check`: exit 0. `pnpm lint` (eslint and import boundaries): exit 0, "no dependency
  violations found (491 modules)". `pnpm typecheck`: exit 0.
- `pnpm test`: **1152 passed, 5 skipped**, exit 0.
- New unit tests: 47 (27 reducer tests in `run-view.test.ts`, 20 component tests in
  `run-live.test.tsx`).
- Mutation check of `run-live.tsx`, 5 injected bugs: late events from an abandoned stream accepted,
  stream kept open at a terminal state, stream not closed on unmount, resume point dropped,
  fault label shown without a fault event. The first run caught 4 of 5. The survivor (late events)
  showed that my assertion could not fail, because it checked the repair counter, which that event
  cannot change. The test now checks the agent log, and the second run caught **5 of 5**. The
  clean file was restored and re-run: 47 passed.
- Playwright, desktop and tablet, final full run: **28 passed** (8 P9-04, 10 P9-05, 10 shell),
  exit 0. Earlier runs of this session had failures that were fixed and are not hidden:
  `Last-Event-ID` read as `undefined` (Playwright's `headers()` omits headers the browser adds
  itself, so the test now uses `allHeaders()`), and one assertion used the unit fixture's wording.
- Stream probe through the Workspace dev proxy: six scripted events arrived about 800 ms apart,
  one by one, so the proxy does not buffer the stream. Checked on `next dev` and in the Playwright
  `next start` build.

## 6. Remaining issues

- **Fixture, not Engine.** The fixture copies the stream format of `server.ts` (named events,
  `id: <seq>`, ends on a terminal state), but it is a copy. Responses and events are validated
  against the C4 schemas, which catches shape drift only.
- **The fixture cuts the first stream of every run once** (`FAKE_ENGINE_DROP_ONCE`, set only in the
  Playwright config), so each browser test also proves a reconnect. The real Engine cuts a stream
  after 15 minutes (`SSE_MAX_DURATION_MS`) or when the session ends. The 15-minute path is not tested.
- **Session revoked mid-stream.** The Engine ends the stream. The page shows "The live connection
  is closed" with a Reconnect button, and the retry is refused if the session is gone. Not tested
  in a browser.
- **Per-user limit of 3 streams** is not tested. A fourth tab would show the closed state.
- **An in-stream `error` event** is handled and unit-tested. The real Engine's wording is not shown.
- **No ghost guide** (P9-09).

## 7. Dependencies or blockers

Needs a real run to be called Done: P5-03 and P5-04 (#44, #45) for real gates and repairs, #53
(P5-08) for a runnable Engine, and P9-04 merged (this branch is stacked on it).

## 8. Recommended next task

P9-06 (verification and delivery), which reuses the same fixture and adds evidence and approval
events. Then the real-Engine run of P9-04 and P9-05 together once #53 lands.
