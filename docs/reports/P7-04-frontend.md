# P7-04 Team Operations UI: frontend report

## 1. Objective

P7-04 is completed. The UI covers teams, projects and tasks, with views that follow the P7-01 scope rules. It uses the same template as Support Desk (P6-05) but looks different: a teal accent instead of violet, team cards and a task board.

## 2. Files

Created:

- `apps/team-operations/src/components/ui/*` and `components/shell/{nav-links,page,shell.module.css}`: the same primitives as Support Desk (P6-05), copied, because apps may not import each other.
- `components/shell/app-shell.tsx` and `index.ts`.
- `components/work/`: `labels.ts`, `task-board.tsx`, `team-cards.tsx`, `project-table.tsx`, `work.module.css`.
- `src/app/(app)/overview/page.tsx` and `src/app/(app)/_components/assignees.ts`.
- Tests: `src/components/components.test.tsx`, `src/components/work/labels.test.ts`, `src/styles/contrast.test.ts`, `src/styles/no-raw-colors.test.ts`.

Modified:

- `src/server/work.ts`: new `workOverview` action.
- `src/styles/tokens.css`: teal accent tokens.
- `src/app/(app)/layout.tsx`, `teams/page.tsx`, `teams/[teamId]/page.tsx`, `projects/[projectId]/page.tsx`, `members/page.tsx`, `app/page.tsx`: new layout and pages.
- `src/app/_components/forms.tsx`: sign-in and invitation go to `/overview`. Task controls are named per task ("Status of …", "Delete …") and show "To do / In progress / Done".
- `src/app/_components/ui.module.css`: a link styled as a button has no underline.
- `src/server/app.integration.test.ts`: overview tests.
- `e2e/smoke.spec.ts`: rewritten for the new flows.
- `vitest.config.ts`: JSX runtime and CSS modules for component tests.

No new dependencies.

## 3. Technical decisions

- **One overview action with the same checks as the routes.** `workOverview` shows a team only with `teams.read` on the team (as `listTeams` does), and a project only with `projects.read` on the team and project chain (as `getTeam` does). It counts tasks only with `tasks.list` on the project (as `listTasks` does). An explicit deny or a missing grant hides the same things as everywhere else. The integration tests compare it with the routes for the owner, manager, member, both guests and the other org. Rejected alternative: page code calling `getTeam` and `listTasks` for every project. That makes many requests and writes a denied audit event for each hidden project.
- **The count action is a page action, not an HTTP route.** It goes through `defineAction` (session, membership, permission, tenant transaction, audit), so the C1 tenant contract is unchanged.
- **Visually distinct but the same template.** The accent tokens move from violet to teal in the app's own `tokens.css`. A new contrast test checks every pair the UI uses against WCAG AA (4.5:1 for text, 3:1 for the focus ring). Layout and primitives match Support Desk. Team cards and a three-column task board give the app its own shape.
- **Content rules from the handoff.** Counts are tasks per state, with no percentages or progress bars, because there is no progress model. The role is shown, not a plan. There are no cross-app links. "Resources" (P7-03) and "Reports" are hidden.
- **Permission-aware views.** A project the viewer can read but whose tasks they cannot list shows "–" in the counts, never a number. A guest gets no Members link and no assignee names. Delete appears only with `tasks.delete`, and the status select only with `tasks.update`. These are hints: every action re-checks.
- **The team crumb on a project page** is loaded only for viewers with org-wide `teams.read`. A guest with only a project grant sees no team crumb, and their page view writes no denied event.
- **Labelled task controls.** Several tasks share one screen, so each select and delete button names its task for screen readers and for tests.

## 4. Tests executed

```
pnpm --filter @lathe/team-operations exec vitest run
LATHE_APP_DB=lathe_p704_team_operations pnpm --filter @lathe/team-operations test:integration
pnpm --filter @lathe/team-operations test:e2e
pnpm format:check
pnpm typecheck
pnpm lint
pnpm test
```

Mutation check: six deliberate faults, one at a time, then restored.

## 5. Results

- Unit: 7 files, 71 passed, exit 0. This includes the 10 contrast pairs and the raw-color scan.
- Integration (real PostgreSQL, app role, fresh database `lathe_p704_team_operations`): 25 passed, exit 0. Eleven of them are new overview tests.
- E2E (production build, throwaway database): 2 passed, exit 0.
  ```
  ok 1 a page without a session sends the visitor to sign-in
  ok 2 a manager builds a team, a project and moves a task; a member sees it, a guest does not
  2 passed (12.1s)
  ```
- Mutations, each caught:
  ```
  M1 overview ignores a project deny:       integration 3 failed | 22 passed
  M2 counts shown without tasks.list:       integration 2 failed | 23 passed
  M3 overview ignores team visibility:      integration 2 failed | 23 passed
  M4 board puts every task in To do:        unit 1 failed | 70 passed
  M5 open tasks include done:               unit 2 failed | 69 passed
  M6 Members link without members.read:     unit 1 failed | 70 passed
  ```
- Repo-wide: `format:check` 0, `typecheck` 0, `lint` 0 (no dependency violations, 459 modules), `pnpm test` 58 files, 867 passed, 5 skipped, exit 0.
  Typecheck first failed on stale, git-ignored `apps/support-desk/.next/types`, which were generated on the P6-05 branch for pages that do not exist here. Deleting the generated folder fixed it; no source change was needed. Lint first failed on non-null assertions in my new tests, which I replaced with a checked helper.
- Visual check: I took screenshots of the overview, teams and board at 1440 px and 820 px, compared them with `docs/design/reference/apps-reference.webp`, then deleted them along with the temporary spec. I fixed the underlined "New team" link.

## 6. Remaining issues

- No "Resources" or "Reports" (P7-03 may be cut; no history exists).
- Task assignment has no UI yet. The API supports it, and cards show the assignee.
- Grant and deny management has no UI. The `/v1/scopes/*` routes exist, but this task's scope is teams, projects and tasks.
- `workOverview` loads one scope context per team and per project. That is fine for the demo sizes (at most 200 teams), but it is not tuned for large orgs.
- The skip link is not shown on focus (same as P6-05).

## 7. Dependencies and blockers

None. Depends on P7-02 (merged in #37). The UI handoff acknowledgment for P6-05 and P7-04 is in the P6-05 branch (`docs/handoffs/architect-to-frontend-ui-reference.md`), so this branch does not edit that file again. Reviewer: architect.

## 8. Recommended next task

P9-01 public landing page (final version due Dec 1).
