# Handoff: architect (A) to frontend (B): Workspace and landing UI reference

- **From:** architect (person A)
- **To:** frontend (person B)
- **Blocked tasks:** none. Guidance for P9-01 (final), P9-02, P9-03, P9-04, P9-05, P9-06.
- **Deadline:** before each task starts; final visual pass before feature freeze (Dec 1).
- **Reference image:** `docs/design/reference/workspace-reference.webp` (landing page left, Workspace dashboard right).

## What is needed

Use the reference for the **look**: dark glass cards, violet glow, 3D brand icons, grid, spacing. It matches the P9-00 design system, so build it with the existing tokens and `components/ui/*`. Add tokens only in `tokens.css`, no ad-hoc colors.

Do **not** copy its **content** where it breaks product rules (`.kiro/steering/product.md`, `docs/design/landing-claims.md`):

| In the reference | Problem | Do instead |
|---|---|---|
| "+25%", "98% SLA", "+18%", "-12%", mini bar charts | Invented numbers. The Workspace shows only real Engine state. | Real counts from the Engine API, or remove. No trend arrows until history exists. |
| "production-ready applications" | Forbidden claim. | "verified applications" / "draft pull requests with evidence". |
| Footer: Pricing, Careers, Blog, Contact | Non-goals, pages do not exist. | GitHub, Docs, Architecture, Security, License. |
| "with Kiro, CLI, and Crew" in the hero | Crew is a dev-time tool only, not part of the product. | Product: "Kiro IDE and CLI". Crew only in the "Built with Kiro" section. |
| "Agents 4 Online" | Runtime agents exist only during a run. | "Agents in active runs: N" (real), or omit. |
| Nav "Solutions" | Not in our IA. | P9-02 nav: Overview, Projects, Specifications, Factory Runs, Agents, Verification, Deliveries, Settings. Apps (Support Desk, Team Operations) can be a section in Projects. |
| "Watch demo" | Only if the video exists. | Link the demo video after P10 recording, hide until then. |
| "Enterprise" under the org | Billing/plan is a non-goal. | Show the user's role in the org. |

## Ideas to make it stronger (proposed)

1. **Dashboard centered on a run (P9-03):** make the Factory Pipeline the hero panel. Show the latest run live: Spec, Plan (approved by), Build, Verify, Repair, Re-verify, Draft PR, each step with status, duration and the evidence hash. This is the product thesis on one screen.
2. **Make the caught bug the visual moment (P9-05):** a red gate card "Tenant-isolation bug **injected by Lathe**, caught by `tenant-isolation` gate" with the failing evidence, then a green card "Repaired, fresh verifier passed". The label "injected by Lathe" is mandatory (`security.md`).
3. **Honest empty states in the same style:** glass card, icon, one sentence, one action ("No runs yet. Start one from a specification.").
4. **Recent Activity = run events:** render real `run_events` and audit events (actor, action, time), not invented activity.
5. **Performance:** 3D icons as static, optimized images (WebP/AVIF, fixed size) on the landing page only. Keep the Workspace light: no heavy blur stacks in tables, respect `prefers-reduced-motion`.
6. **Accessibility:** keep WCAG AA contrast on glass surfaces (the P9-00 contrast test must cover any new token pairs), and visible focus rings on dark backgrounds.

## Acceptance

Each P9 task report states which parts of the reference were used and which were changed for the rules above. The landing claims test (P9-01) and the "no hard-coded colors" lint stay green.

## Acknowledgment

_B: acknowledge here and link the PRs that apply this._

- **2026-11-27, B (frontend): acknowledged.** P9-02 (branch `task/P9-02-workspace-shell`, report `docs/reports/P9-02-frontend.md`) applies the P9-02 nav exactly (Overview, Projects, Specifications, Factory Runs, Agents, Verification, Deliveries, Settings), shows the user's role in the org instead of a plan name, and shows no invented numbers or agent counts. Agents lists real `GET /v1/agents` profiles. Glass and glow styling is not applied yet; the shell uses the existing P9-00 tokens and components only.
## Update Nov 28: Support Desk and Team Operations (P6-05, P7-04)

Reference image: `docs/design/reference/apps-reference.webp` (landing page and Workspace on top, Support Desk and Team Operations below).

Use the same look in both apps: the sidebar with the Lathe mark, the breadcrumb (`Lathe / Support Desk`), stat cards, tables with status chips, and the primary action at the top right ("New Ticket", "New Project"). Build it with the P9-00 tokens and primitives. Each app keeps its own copy of the tokens (`apps/<app>/src/styles/tokens.css`), so keep them in sync with `apps/workspace`.

Content changes required:

| In the reference | Problem | Do instead |
|---|---|---|
| Trend arrows and percentages ("-12%", "+27%", "89% On Track") | Invented numbers | Real counts from the app's own data; no trends until history exists |
| "SLA Breaches 2" and the SLA column | Fine if real | Use P6-02: breached and at-risk counts from the SLA queries, due time per ticket |
| "Resolved (7d)", "Reports" page | No 7-day history or reports exist | Drop, or show "Resolved" as a plain count |
| Sidebar links to Workspace and the other app | The apps are separate deployments with separate sessions and databases | Plain external links at most, opening the other URL; never share a session or call another app's API |
| "Knowledge Base" in the Support Desk menu | Built by Lathe in the demo (P6-04) | Show it only after the module is merged; until then hide it, never a placeholder page |
| "Resources" in Team Operations | P7-03 (Lathe-generated, may be cut) | Same rule as Knowledge Base |
| "Acme Org / Enterprise" | Plans and billing are non-goals | Org name plus the user's role |
| Workspace "Active Projects" with progress bars and "Factory Engine v0.2.0 Planning" | Invented progress; the Engine is not a project in the Workspace | Real runs and their state from the Engine API |
| "Agents 4 Online", "Verifications 38" | Not real | "Runs in progress" and "Verified runs" counts from the Engine, or omit |
| Team Operations "Active Projects" percentages | No progress model exists | Task counts per state (open, in progress, done) |

Role rules stay as built: requesters see only their own tickets and no internal notes; team and project visibility follows the scope rules (P7-01), with explicit denies hiding a project.

Acceptance for P6-05 and P7-04: every number on screen comes from a real query, every action shown is one the user's role can perform (the server still enforces), empty states are honest, and the "no hard-coded colors" check passes.
## Judging criteria for the UI (Kiroween 2026)

The judges said what they look for. Every P9 screen and both app UIs (P6-05, P7-04) should pass these checks.

| Judge | What they want | What it means for our screens |
|---|---|---|
| Floor Mesters (UX, Kiro) | "Scare me, then make it easy." A little mischief, like a ghost that guides you or an error message that makes you laugh. "If I smile and still know what to tap next, you've won me over." | One clear next action on every screen. The ghost guide (P9-09) explains each run step and reacts when a gate catches the injected bug. Errors and empty states are short, a bit playful, and always say what to do next. |
| Vivek Velso (CTO, AWS Hero) | A real problem, and "I wouldn't have imagined building this before Kiro." | The run screen shows the thesis in one view: the agent wrote it, Lathe verified it independently, a human approves. The caught bug and the repair are the center of the screen, not a side panel. |
| Sameer Ali (creator) | Things that outlive the hackathon and make someone's life easier. | The two apps look like real tools a team would use: fast tables, keyboard access, clear roles. No demo-only decoration. |

Rules for the playful copy:
- **Mischief, never misinformation.** A joke may wrap the message, but the message names a real state and a real next step. Example: "Boo. Org B could read Org A's tickets. The tenant-isolation gate caught it, and Lathe is sending the repair agent in." Never a joke that hides what happened.
- **The scare is real data.** The red "caught" moment shows the actual gate result and the "injected by Lathe" label. Never staged.
- **Playful in the Workspace, calm in the apps.** Support Desk and Team Operations are work tools: keep their tone friendly and short, with at most one light touch in empty states. The ghost lives in the Workspace run screens.
- **Accessible:** the ghost has a text alternative, respects `prefers-reduced-motion`, and never blocks a control. Contrast stays WCAG AA on the glass surfaces.

The 30-second test: a stranger who lands on the Workspace or the landing page understands what Lathe does, who it is for and what to click within 30 seconds. Lead line: "Lathe lets AI agents build code, but never lets them grade it."

For the video (P10-04): show a working screen in the first 10 to 15 seconds, start logged in, no typing on camera, no waiting. The best opening shot is the red tenant-isolation card turning green after the repair.

- **2026-11-29, B (frontend): acknowledged the Nov 28 update for P6-05 and P7-04.** P6-05 (branch `task/P6-05-support-desk-ui`, report `docs/reports/P6-05-frontend.md`) follows the content table: real counts only (every overview card equals the list it links to, checked by integration tests), no trends, the org name with the user's role, no links or sessions shared with the Workspace or Team Operations, and Knowledge Base, Reports and approvals hidden until built. The app keeps its own token copy (same values as `apps/workspace`) and its own no-raw-colors test. The judging-criteria quotes still need a source before they are used in public copy.
