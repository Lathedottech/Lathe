# P9-01 final landing page: frontend report

Reassignment: P9-01 moved from B to A on Dec 1 with the human's approval (feature freeze day). Branch `task/P9-01-landing-final` from main `9a0d6ec`.

## 1. Objective completed

P9-01, partially completed: the page, content, claims and tests are done. Not done: browser screenshots and a Playwright smoke run (no dev server was started, see 6).

## 2. Files created or modified

- `apps/workspace/src/app/(marketing)/content.ts` (rewritten: new claims, `DEMO_VIDEO_URL`, `SIGN_IN_URL`)
- `apps/workspace/src/app/(marketing)/page.tsx` (rewritten to the reference look)
- `apps/workspace/src/app/(marketing)/page.module.css` (rewritten, tokens only, glass and glow via `color-mix`)
- `apps/workspace/src/app/(marketing)/icons.tsx` (new, line icons)
- `apps/workspace/src/app/(marketing)/landing.test.tsx` (extended)
- `apps/workspace/public/brand/lathe-mark.svg` (new)
- `docs/design/landing-claims.md` (claim ids and statuses updated)
- `docs/reports/P9-01-frontend.md` (this file)

Not touched: `(app)` routes, `components/ui/*`, `tokens.css`.

## 3. Technical decisions

- **Hero mark is a static SVG** drawn from the brand mark, instead of cropping `docs/assets/brand/lathe-logo.png`. Rejected: the PNG is a light banner (1.6 MB) with a white background that names Crew, so it breaks the dark page and the no-Crew rule.
- **Glass and glow from existing tokens** with `color-mix(in srgb, var(--token) N%, transparent)`. Rejected: new tokens (`tokens.css` is B's) or raw rgba (fails the no-raw-colors test).
- **Status follows files on `main`, not the merged PR list.** PRs #44, #46, #47, #50 merged into stacked branches. Their files (verify step, fault injection, delivery, attack suite) are not on `main`. Rejected: marking them Built. Verify, Deliver, the Engine and the whole loop are "In review" (PRs #45, #53). Plan, Build, Support Desk, Team Operations, foundation, Kiro integration and the verification gates are Built.
- **Evidence in a `<details>` per card** so the page stays clean and each claim keeps keyboard-reachable evidence. Rejected: always-visible link lists.
- **`DEMO_VIDEO_URL = ''`**: the Watch demo button renders only when it is set.
- Old per-capability cards (`tenant-isolation`, `deny-by-default`, `auth-and-orgs`, `audit-log`, `kiro-sandbox`) were folded into the `platform-foundation` and `platform-kiro` cards, keeping their evidence files.
- Used the existing `TopNav` and `Badge`; cards are landing-local.

Reference parts used: dark glass cards, violet glow, 3D mark hero, four-step strip with line icons, "Built on one foundation" with two app cards, platform section, Built with Kiro band. Changed for the content rules: no "Solutions", Pricing, Blog, Docs-as-nav, Crew, "production-ready", Watch demo (hidden), footer limited to five links, no numbers or trends.

## 4. Tests executed

```
pnpm exec vitest run "apps/workspace/src/app/(marketing)" "apps/workspace/src/styles"
pnpm --filter "@lathe/workspace" typecheck
pnpm exec eslint "apps/workspace/src/app/(marketing)"
pnpm exec prettier --check "apps/workspace/src/app/(marketing)" docs/design/landing-claims.md
```

## 5. Test results

- vitest: 3 files, 67 tests passed, exit 0 (includes the no-raw-colors and contrast tests in `src/styles`).
- typecheck: exit 0.
- eslint: exit 0, no output.
- prettier: "All matched files use Prettier code style!", exit 0.

New tests: no Crew, no pricing/careers/blog/contact/solutions links, no percentages or counts, honest "has not been recorded yet" text, footer has exactly five links, demo button hidden while the URL is empty, every image has alt and exists in `public/`, `prefers-reduced-motion` present in the CSS, Sign in goes to `/sign-in`.

## 6. Remaining issues

- Not run: `pnpm build`, Playwright, and screenshots of the page. The visual result is unreviewed in a browser. Contrast uses existing token pairs; the glass mixes were not measured.
- `/sign-in` is a link to an `(app)` route that this task does not own.
- Hero mark is an approximation of the brand mark, not the designer's 3D render. Swap `public/brand/lathe-mark.svg` if a transparent export exists.
- Claims `step-verify`, `step-deliver`, `platform-engine` and `workflow-loop` need updating after #45 and #53 merge. Sign-off column in the claims doc is still "pending".

## 7. Dependencies or blockers

None for this task. Status labels depend on #45 and #53.

## 8. Recommended next task

Record P5-07 (real end-to-end run), then move the four claims above to Built and add a real capture to the page.
