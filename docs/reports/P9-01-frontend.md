# P9-01 Public landing page, final (frontend)

Person: B. Branch: `task/P9-01-landing-final`, from `origin/main` at `9a0d6ec`. Date: 2026-12-01.
The skeleton of this page merged in #16; this replaces its design and updates every claim.

## 1. Objective completed

P9-01, **partially completed**. The final landing page is built at `/` (`apps/workspace`, route
group `(marketing)`): navbar, hero with the glass cube, a four-step "How it works" row, "What exists
today", architecture, a Kiroween 2026 panel, a "Built with Kiro" panel, a final call to action and a
footer. Dark, glassy design in violet, desktop and mobile.

Still open for the task:
- **Person A's sign-off** of `docs/design/landing-claims.md` (every row says `pending`).
- **Real screenshots** of the Workspace and the two apps (none taken; only real captures are allowed).
- **"Watch demo"**, after the video exists (P10-04).

## 2. Files created or modified

Created: `apps/workspace/src/components/marketing/{navbar,hero,steps-row,parts,footer,logo,icons}.tsx`,
`index.ts`, `marketing.module.css`; `apps/workspace/e2e/landing.spec.ts`.

Modified: `apps/workspace/src/app/(marketing)/{page.tsx,content.ts,landing.test.tsx}`,
`apps/workspace/src/styles/tokens.css` (marketing tokens), `apps/workspace/src/styles/contrast.ts`
(marketing contrast pairs), `docs/design/landing-claims.md`, this report.

Deleted: `apps/workspace/src/app/(marketing)/page.module.css` (replaced by the component styles).

## 3. Technical decisions

- **No Tailwind, Framer Motion or lucide-react.** The brief asked for them. The Workspace uses CSS
  modules with tokens and has tests that forbid raw colors outside `tokens.css` and limit what
  marketing files import. Adding three packages, one of which changes how the whole app builds, for
  one page was not worth it. Rejected: adding them and loosening those tests.
- **Motion is CSS only**, so the page ships no client JavaScript: a slow float on the hero cube, and
  a fade-up on scroll with `animation-timeline: view()` inside `@supports`. In a browser without
  scroll-driven animations the sections are simply visible. Both are off under
  `prefers-reduced-motion`.
- **The logo is the brand artwork as a PNG**, served from `public/brand/lathe-logo.png` (512 x 512),
  with an empty alt text because the wordmark next to it names Lathe. An earlier SVG redraw was
  replaced at the owner's request.
- **Icons are inline SVG** in the Lucide style (ISC License), so no icon package.
- **Copy stays in `content.ts`.** Components take props; they may import only types from it (a test
  checks this), so no sentence can bypass the claims list.
- **Evidence links are folded** in a native `<details>`: the cards were dominated by file paths. The
  links stay in the page, open without JavaScript and with the keyboard.
- **Changed from the brief, to keep the page honest** (listed in `landing-claims.md`):
  - "production-ready applications" became "a person approves a draft pull request".
  - "Watch demo" is left out until the video exists.
  - "Sign in" is left out, because the Engine is not hosted publicly.
  - Footer links to pages that do not exist (pricing, careers, social accounts and others) are
    left out. Only page sections and repository files remain.
  - The Kiroween judging-criteria cards became three claims about Lathe with a status each.
  - The submission checklist (API keys, video, 30-second test, deadlines) is left out. It is an
    internal note.
  - The H1 is the brief's headline. The task's hero line "Your Mini Software Factory" is the badge
    above it, and a test checks it is in the hero.
- **Claim statuses re-checked against `main`**: the harness moved to Built (PR #5 merged); the
  workflow, Engine, delivery and Workspace are In review with the merged parts named; the ghost
  guide is Planned.

## 4. Tests executed (exact commands, in `C:\Users\Bg\Lathe`)

```
pnpm lint
pnpm typecheck
pnpm format:check
pnpm test
cd apps/workspace; pnpm exec playwright test e2e/landing.spec.ts --project=desktop
cd apps/workspace; pnpm exec playwright test
```

## 5. Test results

- `pnpm format:check`, `pnpm lint` (eslint and import boundaries), `pnpm typecheck`: exit 0.
- `pnpm test`: **75 files, 1153 passed, 5 skipped**, exit 0. Of these, `landing.test.tsx` has 19
  tests (5 new: hero line in the hero, no demo button, the guard scans the components, component
  imports, components import only types from the content), and the contrast test has 6 new
  marketing pairs, all at WCAG AA.
- Playwright, `e2e/landing.spec.ts` alone: **8 passed**. It checks, at 1440 and 390 px wide: every
  section renders, no horizontal scroll, in-page links reach their section, no request to `/v1/`
  or `/auth/`; plus keyboard focus with a visible outline, motion off under reduced motion, evidence
  opening with the keyboard, and no pricing, demo button or sign-in.
- Playwright, full suite: **34 passed**, exit 0.
- First run of the landing spec had 1 failure, in the test: `locator('summary')` matched the
  evidence toggles too, after they became `<details>`. Fixed by naming the menu. Not a page defect.
- Visual check: full-page screenshots at both widths, reviewed by eye. Fixed from that review: the
  evidence paths dominated every card (now folded), and the final call to action stayed faded at the
  bottom of the page (the fade-up now ends when a section has entered).

## 6. Remaining issues

- **Fonts:** Inter is named in the tokens but not loaded, so the page uses the system font when
  Inter is not installed. Loading it needs a font file in the repo or a fetch at build time.
- **Scroll fade-up** runs only in browsers with scroll-driven animations (Chromium-based now).
  Elsewhere the sections appear without the effect, by design.
- **The page is built from claims, not from screenshots.** The task's showcase of the two apps is
  text until real captures exist.
- **Glass contrast** is checked against the page color, not against each glass card. The glass is 5 %
  white, so the cards are slightly lighter, which only raises the contrast of light text.

## 7. Dependencies or blockers

Person A: sign-off of `docs/design/landing-claims.md`. P10-04: the demo video for "Watch demo".

## 8. Recommended next task

The Workspace re-design, reusing the marketing tokens and glass card where they fit the operator
screens. Then real screenshots for this page once P9-06 merges.
