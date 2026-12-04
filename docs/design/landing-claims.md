# Landing page claims (P9-01)

Every statement on the landing page and the artifact that proves it. The page text lives in `apps/workspace/src/app/(marketing)/content.ts`; this table must list every claim id there with the same status (checked by `landing.test.tsx`). Person A signs off this list before the page is final (Dec 1).

Status values:
- **Built and tested**: merged on `main`, with tests.
- **In review**: partly merged, or in an open pull request. The page says "In review".
- **Planned**: designed in the repository, not built. The page says "Planned".

Not allowed on the page: pricing, invented numbers or metrics, "production ready", deployment claims, screenshots that are not real captures, links to pages that do not exist, a "Watch demo" button before the video exists.

Statuses checked against `origin/main` at `9a0d6ec` (Dec 1).

| Claim id | Section | Status | Evidence | Sign-off |
|---|---|---|---|---|
| `workflow-loop` | How it works | In review | `services/factory-engine/src/orchestrator/state-machine.ts`, `src/pipeline/plan.ts`, `src/pipeline/build.ts` (merged); verify and repair in PR #44, #45 | pending |
| `kiroween-problem` | Kiroween 2026 | Built and tested | `packages/verification-harness/src/gates/protected-paths.ts`, `services/factory-engine/src/pipeline/protected-paths.ts` | pending |
| `kiroween-playful` | Kiroween 2026 | Planned | `docs/handoffs/architect-to-frontend-ui-reference.md` (ghost guide is P9-09, not started) | pending |
| `kiroween-impact` | Kiroween 2026 | Built and tested | `LICENSE`, `templates/app-starter`, `packages/application-foundation/src/index.ts` | pending |
| `kiro-dev-time` | Built with Kiro | Built and tested | `.kiro/specs`, `.kiro/hooks`, `.kiro/steering`, `.kiro/agents`, `docs/kiro-usage.md` | pending |

## Notes for the sign-off

- `kiro-runtime` stays In review: the adapter (P4-01) is merged and tested against the fake ACP server, but no real Kiro CLI run is recorded.
- `kiroween-playful` is Planned: the ghost guide (P9-09) is not started. The card says so.

## Left out of the page on purpose

| Item from the design brief | Why |
|---|---|
| "production-ready applications" in the hero | Not allowed (see above); Lathe delivers draft pull requests a person merges |
| "Watch demo" button | No video yet; added after P10-04 |
| "Sign in" button | The Engine is not hosted publicly, so a public sign-in would lead to a page that cannot work |
| Footer links Pricing, Solutions, Integrations, Blog, Examples, About, Contact, Careers, LinkedIn, YouTube | No such pages exist; pricing is not allowed |
| Kiroween judging criteria and the submission checklist (API keys, video, 30-second test, deadlines) | Internal submission notes, not a visitor's concern; kept in `docs/` |

## Sections not on the page yet

| Section (task text) | Why it is missing | When |
|---|---|---|
| Screenshots of Support Desk, Team Operations and the Workspace | Only real captures are allowed; none are taken yet | after P9-06 merges |
| "Watch demo" | no video yet | after P10-04 |

## Sections removed from the page

The "What exists today" and "Architecture" sections were removed at the owner's request. Their claims are no longer on the page, so their rows are gone from this table.
