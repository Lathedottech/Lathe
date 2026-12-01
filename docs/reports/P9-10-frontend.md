# P9-10 Workspace visual pass (frontend)

Owner moved from B to A on Dec 1 with the human's approval. Branch `task/P9-10-workspace-visual`, built on #60 (P9-04, P9-05, P9-06) and main.

## 1. Objective completed

Partially completed. The visual pass, real overview, sidebar, ghost guide and the injected-by-Lathe labels are done. The delivery approval control is not (see 6). No screenshots were captured: no Engine ran in this session, so nothing was rendered in a browser.

## 2. Files created or modified

- Tokens and theme: `apps/workspace/src/styles/tokens.css` (new `--mono-*` tokens and the `.theme-mono` class, existing tokens untouched), `contrast.ts` (new AA pairs).
- Shell: `components/shell/{app-shell,shell-nav,org-menu,page,sections}.ts(x)`, `shell.module.css`, new `icons.tsx`, `app-links.ts`.
- UI primitives: `components/ui/{surface,states,button,nav}.*` (glass card, `ButtonLink`, 40px targets), `index.ts`.
- New: `components/brand/` (mark via `next/image`), `components/ghost/` (`Ghost`, `lines.ts`, tests), `components/overview/` (view, pipeline helpers, tests).
- Pages: `(app)/overview`, hints on the other section pages, `verification/[runId]`, `deliveries/[runId]`; `sign-in/*`; `components/run/run-live.tsx`, `components/verification/sections.tsx`.
- `next.config.ts` (`devIndicators: false`), `public/brand/lathe-mark.png`, `docs/design/reference/lathe-monochrome-reference.webp`.

## 3. Technical decisions

- Theme as a scoped class `.theme-mono` on the Workspace shell and sign-in. Rejected: changing the base tokens, because `(marketing)` (PR #61) shares them.
- "Overview" is renamed "Workspace" in the nav (href `/overview` unchanged). Test updated.
- Specifications count is summed from `listSpecs` of up to 20 projects and shown only when every page was read. The C4 `Overview` has no spec count. Rejected: a number from a partial read.
- Recent activity is the `recentRuns` of `getOverview` (state and `updatedAt`), not per-run SSE events. Rejected: opening one stream per run on a page load.
- Pipeline highlights only the latest run's current step. It does not mark earlier steps done, because Repair is optional.
- Ghost sits in the page flow (never fixed or absolute), the drawing is `aria-hidden`, the sentence is the text alternative, animation stops under `prefers-reduced-motion`. It says "Boo..." only when the tenant-isolation gate failed and the run or report carries an injected fault. After a passing re-verification it says the fault was caught and repaired.
- App links read `NEXT_PUBLIC_SUPPORT_DESK_URL` and `NEXT_PUBLIC_TEAM_OPERATIONS_URL` on the server, accept only http(s), default to `http://localhost:3001` and `:3002`. They open in a new tab with `rel="noopener noreferrer"`.

## 4. Tests executed

- `pnpm exec vitest run apps/workspace`
- `pnpm --filter @lathe/workspace typecheck`
- `pnpm exec eslint` and `pnpm exec prettier --write` on the changed files

## 5. Test results

- Vitest: 17 files, 292 tests passed (first run found two failing contrast pairs on the active-nav background and a URL expectation; both fixed, not weakened: the pairs were narrowed to the combinations actually used).
- Typecheck: exit 0. ESLint: no output. Prettier applied.
- Not run: Playwright and any real-Engine check (no Engine in this session), `next build`.

## 6. Remaining issues

- **Delivery approval control (B's #60 item) not implemented.** `decideDelivery` needs the sha256 of the exact content approved, and C4 gives the Workspace no field for it. Needs a handoff to `architect` and `backend-agent`.
- **Injected labels.** Done on the failing gate (run screen already showed it; verification key results now do too) and on the build patch (attempt 0) of a run with an injected fault. The patch label comes from the run's `faultInjection`, since C4 has no per-patch flag.
- `.env.example` should list the two `NEXT_PUBLIC_*` names (not my path).
- Specifications, Runs, Verification and Deliveries index pages are still pointers to Projects with a ghost line. Making them real lists needs C4 list routes across projects.
- Contrast was checked by token pairs only, not by a rendered scan.

## 7. Dependencies or blockers

None for merge. Depends on #60.

## 8. Recommended next task

Capture screenshots against a real Engine, then the delivery approval handoff.

## Reference use

Used: dark glass cards, silver and white highlights, sidebar with mark, Applications group, stat cards, hero, Recent activity, Factory pipeline. Changed per the UI reference rules: no percentages, trends or bar charts; no "Enterprise" (role shown instead); "Solutions" renamed to Applications; no search, bell or avatar widgets.
