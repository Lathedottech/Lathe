# P6-05 Support Desk UI: frontend report

## 1. Objective

P6-05 is completed, with one scope note. The task line lists "approvals", but approvals are P6-03, which is cut from the demo (plan of Nov 27). The UI shows no approval screen and no placeholder for one. Everything else in the task line is built: ticket list and detail, assignment, SLA badges, org switcher and members.

## 2. Files

Created:

- `apps/support-desk/src/components/ui/`: `chip`, `stat-card`, `table`, `empty-state`, `page-header`, `filter-tabs` (each `.tsx` + `.module.css`), `cx.ts`, `index.ts`.
- `apps/support-desk/src/components/shell/`: `app-shell.tsx`, `nav-links.tsx`, `page.tsx`, `shell.module.css`, `index.ts`.
- `apps/support-desk/src/components/tickets/`: `labels.ts`, `filters.ts`, `ticket-chips.tsx`, `ticket-table.tsx`, `ticket-page.module.css`.
- `apps/support-desk/src/app/(app)/overview/page.tsx`, `src/app/(app)/tickets/new/page.tsx`, `src/app/(app)/_components/assignees.ts`.
- Tests: `src/components/tickets/tickets-ui.test.ts`, `src/components/components.test.tsx`, `src/styles/no-raw-colors.test.ts`.

Modified:

- `src/server/tickets.ts`: new `ticketCounts` action.
- `src/app/(app)/layout.tsx`, `tickets/page.tsx`, `tickets/[id]/page.tsx`, `members/page.tsx`, `app/page.tsx`: new layout and pages.
- `src/app/_components/forms.tsx`: sign-in and invitation go to `/overview`; a new ticket opens its own page; status and priority options show capitalized text with unchanged values.
- `src/app/_components/ui.module.css`: a link styled as a button has no underline.
- `src/app/(app)/_components/sla-badge.tsx` and `.module.css`: `SlaBadge` replaced by `SlaChip`; `SlaDetail` uses the short time format.
- `src/server/app.integration.test.ts`: overview-count tests.
- `e2e/smoke.spec.ts`: rewritten for the new flows.
- `vitest.config.ts`: JSX runtime and CSS modules for component tests.
- `docs/handoffs/architect-to-frontend-ui-reference.md`: B's acknowledgment.

No new dependencies.

## 3. Technical decisions

- **Real counts from one action.** `ticketCounts` counts with the same `visible()` rule and the same SQL SLA conditions as `listTickets`, so each overview card equals the list it links to. The integration tests check this for staff, a requester and the other org, and at an injected time where the breached and at-risk queues differ. Rejected alternative: counting the first page of `listTickets`. It stops at 100 rows and would undercount.
- **The count action is a page action, not an HTTP route.** It goes through `defineAction` (session, membership, permission, tenant transaction, audit) like every page read. No new route, so the C1 tenant contract is unchanged.
- **Own primitives in the app.** Apps may not import `apps/workspace` (dependency rules), so the app has a small set of primitives on its own copy of the P9-00 tokens. The copy differs from the Workspace tokens only in its header comment (checked with `Compare-Object`). Rejected alternative: a shared UI package. It would be a new package and an architecture change.
- **Content rules from the handoff.** Every number is a real count with no trend or percentage. The org menu shows the role, not a plan. There are no links to the Workspace or the other app. Knowledge Base, Reports and approvals are hidden (not built). Ticket ids such as "SD-482" are not shown, because tickets have no human-readable number.
- **Filters are links.** One active filter at a time (`status`, `assignee=me`, `sla`), read from the URL. A requester who types a staff queue URL gets "All" (`parseTicketFilter`). The action would only return their own tickets anyway.
- **Requester view.** The title is "Your requests", with no SLA or "assigned to me" cards, no Assignee column (members cannot be read), and no Members link. The ticket page shows "A support agent" instead of a name.
- **New ticket is its own page** (`/tickets/new`), and creating a ticket opens it. Rejected alternative: the inline form on the list. It hid the result and made the list long.
- **Accessibility.** The sidebar and tabs use `aria-current`. Tables have real header cells and a hidden caption, and cards are links. States are shown in words, with color only repeating them. The layout collapses below 56 rem.

## 4. Tests executed

```
pnpm --filter @lathe/support-desk exec vitest run
LATHE_APP_DB=lathe_p605_support_desk pnpm --filter @lathe/support-desk test:integration
pnpm --filter @lathe/support-desk test:e2e
pnpm install --frozen-lockfile
pnpm format:check
pnpm typecheck
pnpm lint
pnpm test
```

Mutation check: five deliberate faults, one at a time, then restored.

## 5. Results

- Unit: 7 files, 75 passed, exit 0.
- Integration (real PostgreSQL, app role, fresh database `lathe_p605_support_desk`): 33 passed, exit 0. Seven of them are new overview-count tests.
- E2E (production build, throwaway database): 4 passed, exit 0.
  ```
  ok 1 a page without a session sends the visitor to sign-in
  ok 2 a requester sees only their own view: no SLA queues, no members, no priority
  ok 3 a requester opens a ticket; staff work it with an internal note the requester never sees
  ok 4 org b never sees org a's tickets, in the list, the counts or by URL
  4 passed (12.7s)
  ```
- Mutations, each caught:
  ```
  M1 counts ignore requester visibility:      integration 2 failed | 30 passed
  M2 breached card uses the at-risk rule:     integration 1 failed | 32 passed
  M3 requester gets staff queues by URL:      unit 1 failed | 74 passed
  M4 assignee column shown to requesters:     unit 2 failed | 73 passed
  M5 Members link without members.read:       unit 1 failed | 74 passed
  ```
  M2 first passed (exit 0) because no ticket was at risk at real time. I added the injected-clock test, and then M2 was caught.
- Repo-wide: `format:check` 0, `typecheck` 0, `lint` 0 (no dependency violations, 459 modules), `pnpm test` 57 files, 861 passed, 5 skipped, exit 0.
  The first repo-wide run failed in `services/factory-engine` (`Cannot find module 'fastify'`). Local `node_modules` predated #32. `pnpm install --frozen-lockfile` fixed it, and the lockfile did not change.
- Visual check: I took screenshots of the overview, tickets list, ticket page and members page at 1440 px and 820 px, compared them with `docs/design/reference/apps-reference.webp`, then deleted them along with the temporary spec. I fixed one problem found this way: the "New ticket" link was underlined.

## 6. Remaining issues

- No approvals UI (P6-03 cut).
- The Knowledge Base menu entry stays hidden until P6-04 is merged.
- Times use the server's time zone (`toLocaleString`). That matches the rest of the app, but users in another zone see server time.
- The skip link uses `visually-hidden` and is not shown on focus.
- Rows in the ticket list are not clickable as a whole. Only the title is a link.

## 7. Dependencies and blockers

None. Depends on P6-02 (merged in #35). Reviewer: architect.

## 8. Recommended next task

P7-04 Team Operations UI, with the same primitives and rules.
