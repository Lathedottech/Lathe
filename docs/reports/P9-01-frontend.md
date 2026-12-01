# P9-01 final landing page: frontend report
Rework to the monochrome Lathe reference (`docs/design/reference/lathe-monochrome-reference.webp`). Branch `task/P9-01-landing-final`.
## 1. Objective completed
P9-01, partially completed: page, content, claims and tests are done. Not done: browser screenshots and a Playwright smoke run (no dev server started).
## 2. Files created or modified
- `apps/workspace/src/app/(marketing)/{content.ts,page.tsx,page.module.css,icons.tsx,landing.test.tsx}`
- `apps/workspace/public/brand/lathe-mark.png` (official 3D mark, added); `lathe-mark.svg` (deleted)
- `docs/design/reference/lathe-monochrome-reference.webp` (added)
- `docs/design/landing-claims.md`, this report
Not touched: `(app)` routes, `components/ui/*`, `tokens.css`.
## 3. Technical decisions
- **Official PNG via `next/image` with `unoptimized`**, so `src` stays `/brand/lathe-mark.png` and the page stays static. Rejected: the optimizer (needs a runtime image route).
- **Monochrome from tokens**: white and gray `color-mix` glass and glow, white pill buttons. Rejected: new tokens or raw colors.
- **"The bug we planted"** is a CSS-only failure card (fog drift and ghost flicker, both off under `prefers-reduced-motion`), labeled "injected by Lathe". Its status chip is the real `workflow-loop` claim (In review), with its "not recorded yet" text. Rejected: a Built chip before P5-07 is recorded.
- **`platform-engine` replaced by `platform-agents`** (Planner, Builder, Repair; evidence is the three `integrations/kiro/agents/*.json` files, Built). The Engine claim leaves the page; it is still in review in PR #53.
- "Solutions" is now an allowed nav item and section; the test still forbids pricing, careers, blog and contact links.
## 4. Tests executed
```
pnpm exec vitest run "apps/workspace/src/app/(marketing)"
pnpm --filter "@lathe/workspace" typecheck
pnpm exec eslint "apps/workspace/src/app/(marketing)"
pnpm exec prettier --write "apps/workspace/src/app/(marketing)" docs/design/landing-claims.md
```
## 5. Test results
Vitest: 29 passed (29), exit 0. Typecheck: exit 0. ESLint: exit 0. Prettier applied.
## 6. Remaining issues
- No browser capture, so the layout and the glass look are unchecked visually. The shared `Badge` accent tone keeps its violet tint (shared component, not touched).
- Contrast is by token choice (white and gray on black), not measured on the page.
- The planted-bug resolution line is mandated copy in the past tense; the chip and the "not recorded yet" line beside it carry the honest status.
## 7. Dependencies or blockers
None.
## 8. Recommended next task
Screenshots and Playwright smoke (P9-01 evidence), then the sign-off column in `landing-claims.md`.
