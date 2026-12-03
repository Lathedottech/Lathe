# Landing page claims (P9-01)

Every statement on the landing page and the artifact that proves it. The page text lives in `apps/workspace/src/app/(marketing)/content.ts`; this table must list every claim id there (checked by `landing.test.tsx`). Final version, Dec 1 (P9-01 moved from B to A with the human's approval).

Status values:
- **Built and tested**: merged on `main`, with tests. Evidence is files on `main`.
- **In review**: code exists in an open pull request, not merged. Evidence includes the PR URL.
- **Planned**: designed in the repository, not built. The page says "Planned".

Not allowed on the page: pricing, invented numbers or metrics, "production ready", deployment claims, Kiro Crew (a development tool, not a product feature), screenshots that are not real captures, a "Watch demo" button before `DEMO_VIDEO_URL` is set.

Hero (not a capability claim, states the design): "Lathe: your Mini Software Factory. Build, verify and deliver applications with AI agents. An agent writes the code. Lathe verifies it with deterministic gates the agent cannot edit, and a human approves what ships." It is backed by `step-verify` and `platform-verification`: the Engine runs the gates in a fresh container, and the protected-path gate rejects agent patches to the harness.

| Claim id | Section | Status | Evidence | Sign-off |
|---|---|---|---|---|
| `step-specify` | How it works | Built and tested | `services/factory-engine/src/pipeline/plan.ts`, `plan.test.ts`, `src/approvals/approvals.ts` | pending |
| `step-build` | How it works | Built and tested | `services/factory-engine/src/pipeline/build.ts`, `build.test.ts`, `integrations/kiro/src/sandbox/docker-sandbox.ts` | pending |
| `step-verify` | How it works | In review | PR #45 (verify step, repair loop, fault injection). Harness `runner.ts` and the tenant-isolation suite are on `main` | pending |
| `step-deliver` | How it works | In review | PR #53 (delivery behind an Engine port, composition root), `docs/architecture/06-github-delivery.md` | pending |
| `workflow-loop` | The bug we planted | In review | PR #45, PR #53, `docs/architecture/05-verification-repair-loop.md`. A real end-to-end run (P5-07) is not recorded; the page says so | pending |
| `app-support-desk` | Solutions | Built and tested | `apps/support-desk/src/server/app.integration.test.ts`, `src/sla/sla.test.ts`, `docs/reports/P6-05-frontend.md` | pending |
| `app-team-operations` | Solutions | Built and tested | `apps/team-operations/src/server/app.integration.test.ts`, `docs/reports/P7-02-backend.md`, `docs/reports/P7-04-frontend.md` | pending |
| `platform-foundation` | The Lathe platform | Built and tested | `packages/application-foundation/migrations/0002_tenancy_rls.sql`, `src/tenancy/tenancy.integration.test.ts`, `src/authz/authz.integration.test.ts`, `src/audit/audit.ts` | pending |
| `platform-kiro` | The Lathe platform | Built and tested | `integrations/kiro/src/adapter.ts`, `src/sandbox/docker-args.test.ts`, `agents/builder.json`, `docs/spikes/kiro-acp.md` | pending |
| `platform-verification` | The Lathe platform | Built and tested | `packages/verification-harness/src/gates/protected-paths.ts`, `suites/tenant-isolation/tenant-isolation.test.ts`, `suites/rbac/rbac.test.ts`. The property-based suite and the secret scan and dependency audit gate are in review (PR #49) and are not claimed | pending |
| `platform-agents` | The Lathe platform | Built and tested | `integrations/kiro/agents/planner.json`, `builder.json`, `repair.json` | pending |
| `kiroween-problem` | Kiroween 2026 | Built and tested | `packages/verification-harness/src/gates/protected-paths.ts`, `services/factory-engine/src/pipeline/protected-paths.ts` | pending |
| `kiroween-playful` | Kiroween 2026 | Planned | `docs/handoffs/architect-to-frontend-ui-reference.md` (ghost guide P9-09) | pending |
| `kiroween-impact` | Kiroween 2026 | Built and tested | `LICENSE`, `templates/app-starter`, `packages/application-foundation/src/index.ts` | pending |
| `kiro-dev-time` | Built with Kiro | Built and tested | `.kiro/agents`, `.kiro/steering`, `.kiro/specs`, `docs/kiro-usage.md` | pending |

## Notes for the sign-off

- Status follows the files on `main` at `9a0d6ec`, not the list of merged pull requests: several merged PRs (#44, #46, #47, #50) landed in stacked branches and reach `main` only through #45 and #53.
- The ghost in "The bug we planted" is a hand-drawn joke around a real behavior: the tenant-isolation gate in `packages/verification-harness/suites/tenant-isolation/`. The labeled injected-bug demo (`injected by Lathe`) is not claimed on the page until P5-07 is recorded.
- `step-verify` and `step-deliver` move to Built when #45 and #53 merge. `workflow-loop` moves when P5-07 has a recorded real run.
- The "The bug we planted" card (with its timeline and the line "This is the demo loop. A full run with real Kiro is being recorded.") is an illustration of the demo scenario (P5-07), labeled "injected by Lathe", and the real status of `workflow-loop` (In review) is in the Status strip. Per-card status chips and evidence toggles are gone: the Status strip lists each part by status and links to its first evidence item. The Built with Kiro band shows no Kiro logo because no official logo file is in `apps/workspace/public/brand/`. The page never says Built until a real run is recorded.
- The mark is the official 3D mark (`apps/workspace/public/brand/lathe-mark.png`); the hand-drawn SVG was removed. The brand banner in `docs/assets/brand/lathe-logo.png` is a light-background image that also names Crew, so it is not used on the dark page.

## Sections not on the page yet

| Section | Why it is missing | When |
|---|---|---|
| Workspace screenshots | no real capture selected for the page | after the Workspace screens merge |
| "Watch demo" | no video yet; the button renders only when `DEMO_VIDEO_URL` is set | after P10-04 |
