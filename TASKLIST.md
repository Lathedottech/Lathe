# Task List: Kiroween 2026 MVP

Task status is tracked in the [Status](#status) section. Task definitions below are the plan. Plan and dates: [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md). Post-hackathon tasks: [docs/backlog/full-platform-tasklist.md](docs/backlog/full-platform-tasklist.md).

**Priority (MoSCoW):** Must / Should / Could. Cut order when behind: Could → Should → Lathe-generated Team Operations module.
**Agent (dev-time role, definitions in `.kiro/agents/`):** `architect`, `backend`, `frontend`, `kiro-integration`, `security`, `verification`, `devops`, `documentation`. `security` reviews and holds a veto but does not write source. `lathe-runtime` means the code is produced by a Lathe run, with `backend` (Kiro IDE) as fallback owner. Reviewers and parallel waves: `docs/agents/task-ownership.md`, `docs/agents/workstreams.md`.
People: **A** (lead, architect) and **B** (fullstack) split the tasks, see `docs/agents/two-person-plan.md`; per-task Person and Tier are in `docs/agents/task-ownership.md`. Tier 1 is needed for the demo and submission, Tier 2 is planned but cuttable, Tier 3 is cut first.  **Format:** **ID. Title** (due date): description. Pri | Deps | Agent | Files | Acceptance | Tests.

---

## Status

Last updated: 2026-11-28, recorded by the coordinator on behalf of `documentation` from merged pull requests, their reviews, and the reports in `docs/reports/`.

**Rule:** a task is **Done** only when it is merged to `main` with an approving review and a task report with real command output. A pull request merged into another task's branch (a stacked PR) is still **In review** until that stack reaches `main`. Allowed values: Not started, In progress, Reported, In review, Done, Blocked, Failed.
Only tasks that have started are listed. **Every task not listed is Not started.**

| ID | Status | Evidence | Open items |
|---|---|---|---|
| P0-01 Repository init | Done | Public repo [lathedottech/Lathe](https://github.com/lathedottech/Lathe), MIT license, `.kiro/` tracked, `main` protected | Social preview upload unconfirmed |
| P0-02 Lean monorepo | Done | [report](docs/reports/P0-02-devops.md), [review](docs/reviews/P0-02-architect.md) | Node 22 not tested |
| P0-03 ADRs D1-D6 | Done | [report](docs/reports/P0-03-architect.md), [approval](docs/reviews/P0-03-human.md) | ADR 0003 approved in #15 |
| P0-04 Kiro go/no-go spike | Done | #8: ACP in a hardened container works (mode B); [ADR 0003 approval](docs/reviews/ADR-0003-human.md) | Kiro terms for automated use on the Free plan unconfirmed |
| P0-05 Dev-time Kiro setup | In review | #27 | Changes requested: save-hook test command; hooks firing in the IDE not yet checked |
| P0-06 CI and protection | Done | #6; `main` requires CI, one approval and code-owner review | |
| P0-07 Interface contracts C1-C4 | Done | #4 (v1.1), #15 (v1.2), C1 frozen in #18 | C1 v2 (scopes, Team Operations projects and tasks) pending the scopes handoff |
| P0-08 Agent team setup | Done | [approval](docs/reviews/P0-08-human.md) | |
| P0-10 Import boundaries | Done | #12 | |
| P1-01 Schema, migrations, audit table | Done | #1 | |
| P1-02 Tenancy and RLS | Done | #3 | |
| P1-03 Auth | Done | #9 | Follow-ups: separate auth DB role; `ipAddressHeaders` default |
| P1-04 Orgs and invitations | Done | #10 | Follow-ups: bind invite to email; bound invite TTL |
| P1-05 Authorization and audit write | Done | #11 | |
| P1-06 Tenant contract | Done | #18 | |
| P1-07 Template app and generator | Done | #30 (together with P6-01) | |
| P2-01 Runner, result schema, CLI | Done | #5 | |
| P2-02 Protected-path check | Done | #5 (#7 merged into it) | |
| P2-03 Build, type, lint, test gates | In review | #22 | Changes requested: remaining `.fails` bypasses, `@ts-expect-error`, deleted tests, `tsconfig` weakening |
| P2-04 Tenant isolation suite | In review | #23, merged into the #22 stack | Org id must come from a trusted source, fail closed |
| P2-05 RBAC matrix and deny-by-default | In review | #24, merged into the #22 stack | |
| P2-06 Property-based suite | In review | #26, merged into the P2-05 branch, not on `main` yet | Use the contract `idField`, fail closed |
| P2-07 Secret scan and dependency audit | In review | #28, merged into the P2-06 branch, not on `main` yet | Real `pnpm audit` not run |
| P3-01 Engine schema and spec/plan types | Done | #19 | |
| P3-02 Run state machine | In review | #20 | B's insert-guard point fixed in `467117a`, waiting for re-review |
| P3-03 Evidence and approvals | In review | #21, merged into #20 | Reaches `main` with #20 |
| P3-04 Engine API and SSE | In review (partial) | #32 | Changes requested: separation of duties, SSE after session revocation, per-org run store; no Postgres store |
| P4-01 Kiro adapter | In review | #33 | Changes requested: `execute` command paths; real-CLI smoke not run |
| P4-02 Hardened sandbox | In review | #34, merged into #33 | Live check 10/10; reaches `main` with #33 |
| P4-03 Worktree and diff | In review | #36 | Changes requested: host git config ignored |
| P4-04 Runtime agent configs | In review | #41 | Real CLI load not run (needs Kiro login) |
| P5-01 Plan step | In review | #42 | Tested with fakes only |
| P5-02 Build step | In review | #43 | Tested with fakes only |
| P5-03 Independent verification | In review | #44 | No real verifier container run yet |
| P5-04 Repair loop | In review | #45 | Final run reason is `verification_failed`, not `repair_exhausted` |
| P5-05 Demo fault injection | In review | #46 | Check that the injected change still compiles |
| P6-01 Support Desk scaffold | Done | #30 | |
| P6-02 SLA | Done | #35 | |
| P7-01 Hierarchical scopes | Done | #25 | |
| P7-02 Team Operations scaffold | Done | #37 | Projects and tasks not in the app's tenant contract yet |
| P8-01 Branch, commit, draft PR | In review | #47 | No real GitHub call; not wired in the Engine composition root |
| P8-02 CI verify workflow | Done | #38 | |
| P9-00 Design system and wireframes | Done | #13, UI reference in #31 | |
| P9-01 Public landing page | In progress | Skeleton merged in #16 | Final version due Dec 1 |
| P9-02 Workspace shell and navigation | Done | #39 | |

Not started: P0-09, P5-06, P5-07, P6-03, P6-04, P6-05, P7-03, P7-04, P9-03 to P9-08, P10-01 to P10-04, and Team C tasks P11-01 to P11-12 (P10-01 to P10-03 are delivered through P11-03, P11-04, P11-06, P11-08 and P11-09).

### Update 2026-12-04 (submission day)

Recorded by the coordinator for `documentation`. Rows above are from Nov 28; this section supersedes them where they differ.

- **Merged to `main` since Nov 28:** #20, #22 (P2-03 gates), #32, #33, #36, #48, #51, #54 (P6-05 Support Desk UI), #55 (P7-04 Team Operations UI), #56, #57 (P3-05 read routes), #58 (P9-04), #59 (P9-05 live run screen), #66 (P9-01 landing). Several earlier PRs (#43, #44, #46, #47, #49, #50, #60) were merged into stacked branches and reach `main` only through #45 and #53.
- **P5-07 real end-to-end run: Reported.** Run `598af208` on the local demo build (branch `demo/p5-07-run`) went plan, approval, build, labeled fault, failed verification (type errors), repair, failed verification (KB Tenant-Scope Regression caught the fault), repair, passed verification, `AWAITING_APPROVAL`. Evidence: `docs/demo/run-598af208/`. Not done: delivery approval and draft PR (no GitHub token).
- **In review:** #45 (P5-04 repair loop), #53 (P5-08 composition root; security findings M1 fix before merge, M2 and M3 accepted MVP risks with follow-ups), #63, #67 (P11-03), #68 and #71 (P11-04, P11-09), #69 (P11-07), #70 (P9-01 follow-up).
- **Deployed (P11-06, in review in #67):** Support Desk and Team Operations on Vercel with Neon; landing page on Vercel. The Factory Engine is not hosted (product non-goal).
- **Deferred by [ADR 0008](docs/adr/0008-mvp-verification-gates.md):** live tenant-isolation, RBAC, property and security gates (need the app launcher, P2-08).
- **Not started:** P0-09, P6-03, P6-04, P7-03, Lathe-generated Team Operations module.
### Next dependency-ready tasks

- Merge the stacks in order: #20; #33; #22; then #36 → #41 and #42 → #43 → #44 → #45, #46, #47.
- Engine composition root (`main.ts`) wiring the real Kiro adapter, sandbox, Postgres stores and GitHub client, then the P5-07 rehearsal.
- P9-04 and P9-05 (B) against the P3-04 routes.
- Team C: P11-01, P11-02, P11-04, P11-05.
---

## P0. Bootstrap and Kiro go/no-go

**P0-01. Repository init** (Nov 15): git, LICENSE (decision D16), `.gitignore` that does **not** ignore `.kiro/`, `.nvmrc` (Node 22), `.editorconfig`, public GitHub repo. Must | none | devops | root files | License detected by GitHub; `.kiro/` tracked | `git check-ignore .kiro` returns nothing.

**P0-02. Lean monorepo** (Nov 16): pnpm workspace with only `packages/application-foundation` and `verification`; `tsconfig.base.json` strict; ESLint, Prettier, Vitest; `infra/docker-compose.yml` with Postgres 16. Must | P0-01 | devops | `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `infra/docker-compose.yml` | `pnpm i && pnpm typecheck && pnpm test` pass; Postgres starts | One real test per package.

**P0-03. ADRs D1–D6** (Nov 16): short records of approved decisions. Must | approval | architect | `docs/adr/0001..0006-*.md` | Context, options, decision, consequences each | Review.

**P0-04. Kiro go/no-go spike** (Nov 17): pin and update Kiro CLI; in a Docker container on WSL2 run `initialize` → `session/new` → `session/prompt` (write a file) → `session/cancel`; load a custom agent from workspace `.kiro/agents`; test `--trust-tools`; record auth method, event shapes, network endpoints Kiro needs. Try paths A → D (plan §P0). Must | P0-02 | kiro-integration | `scripts/spikes/acp-handshake.ts`, `docs/spikes/kiro-acp.md` | Written go/no-go with chosen path and evidence | Script re-runs from clean clone.

**P0-05. Dev-time Kiro setup** (Nov 16): steering (product, tech stack, tenancy and security rules, "never edit `packages/verification-harness/` to make a check pass"), hooks (typecheck/test on save for the changed package; warn on edits under `packages/verification-harness/` or `.github/`), one spec per phase in `.kiro/specs/`. Must | P0-01 | architect | `.kiro/steering/*`, `.kiro/hooks/*`, `.kiro/specs/*` | Hooks fire in Kiro IDE; steering loaded | Manual check, recorded for write-up.

**P0-07. Interface contracts C1–C4** (Nov 18): create the `packages/shared-contracts` package and write and freeze `src/kiro-adapter.ts` (C2), `src/gates.ts` (C3), `src/api.ts` (C4) and a draft of `packages/shared-contracts/src/tenant-contract.ts` (C1), each with doc comments and listed consumers. Must | P0-02 | architect | `packages/shared-contracts/src/*`, `packages/shared-contracts/src/tenant-contract.ts` | Compiles; consumers listed; frozen date in header; reviewed by every consumer role | Typecheck; a type-level test per contract.

**P0-08. Agent team setup** (Nov 15): `.kiro/agents/*.md`, `AGENTS.md`, steering, `docs/agents/*`, `docs/kiro-usage.md`. Must | none | architect | `.kiro/agents/*`, `AGENTS.md`, `.kiro/steering/*`, `docs/agents/*` | Human reviews and approves before any implementation task starts; agents load in the IDE | Load each agent in Kiro IDE and confirm resources and permissions resolve.

**P0-09. Kiro feature evaluation: Crew, MCP, powers** (Nov 19): check whether Kiro Crew can dispatch the workspace profiles in `.kiro/agents/` and honour their `permissions` deny rules (try one write to `packages/verification-harness/` from a non-owner profile and confirm it is blocked); evaluate dev-time MCP candidates (read-only Postgres, GitHub status) and installed powers; adopt only what removes a concrete step; record every outcome, including "not adopted", in `docs/kiro-usage.md`. If MCP is adopted, add `.kiro/settings/mcp.json` with credentials as `${VAR}` references only. Runtime sessions keep `mcpServers: []`. Should | P0-08, P0-01 | architect | `docs/kiro-usage.md`, `.kiro/settings/mcp.json` (only if adopted) | Each of Crew, MCP and powers has a recorded result with evidence; deny-rule test result recorded; no secret in the config | Manual test transcript attached to the report.

**P0-10. Import-boundary enforcement** (Nov 19): enforce the dependency table in `.kiro/steering/architecture.md` (allowed imports per package, no cycles, harness imports only `shared-contracts`, no `integrations/*` import outside the Engine composition root) with the lint tooling, run in CI. Must | P0-02 | devops | `eslint.config.js` (or the chosen tool's config), CI step | A deliberate violation in a scratch file fails lint; the clean tree passes | Lint run on a violating fixture and on the tree, output attached.
**P0-06. CI and protection** (Nov 17): GitHub Actions typecheck/lint/test; CODEOWNERS for `packages/verification-harness/`, `.github/`, `packages/application-foundation/src/{tenancy,authz}`; branch protection on `main`. Must | P0-02 | devops | `.github/workflows/ci.yml`, `.github/CODEOWNERS` | CI required on PRs; direct push to `main` blocked | Test PR.

## P1. Skeleton

**P1-01. Schema, migrations, audit table** (Nov 17): Drizzle schema for organizations, memberships, audit_events (auth tables from the library); app DB role is non-owner, no `BYPASSRLS`; audit table has no UPDATE/DELETE grants. Must | P0-02 | backend | `packages/application-foundation/src/db/*`, `packages/application-foundation/migrations/*` | Migrations up/down on clean DB | Migration test; UPDATE on audit denied.

**P1-02. Tenancy with RLS** (Nov 18): `tenantTable()` helper adding `org_id` + FORCE RLS policy; `withTenant(orgId, fn)` runs a transaction with `SET LOCAL app.org_id`. Must | P1-01 | backend | `packages/application-foundation/src/tenancy/*` | No context → 0 rows; wrong org → 0 rows; inserts with other org rejected | Integration on real Postgres; concurrent pool-leak test.

**P1-03. Authentication via library** (Nov 18): integrate the D10 library: email/password, sessions, CSRF, rate limit; `getPrincipal()`; seed script with demo users. Must | P1-01 | backend | `packages/application-foundation/src/auth/*` | Login/logout/expiry work; no secrets in logs | Integration incl. expired and forged session.

**P1-04. Organizations and memberships** (Nov 19): create org, invite link, accept, change role, remove, switch org; last owner cannot leave. Must | P1-02, P1-03 | backend | `packages/application-foundation/src/orgs/*` | Org taken from membership, never request input | Unit + integration + cross-org tests.

**P1-05. Authorization and audit write** (Nov 19): per-app role→permission map; `defineAction({ permission, input, handler })` runs auth → membership → `can()` → `withTenant` → handler → audit in one transaction; unknown role or permission denies. Must | P1-04 | backend | `packages/application-foundation/src/authz/*`, `packages/application-foundation/src/audit/*` | Action without permission fails typecheck; denied call writes audit event | Unit; fast-check: no grant without explicit permission.

**P1-06. Tenant contract** (Nov 20): `defineTenantContract({ tables, actions, roles, fixtures })` that each app exports; consumed by the harness. Must | P1-05 | architect | `packages/shared-contracts/src/tenant-contract.ts` | Template app contract validates | Unit (invalid contracts rejected).

**P1-07. Template app and generator** (Nov 21): Next.js starter: login, org switcher, members page, one example tenant resource ("notes"), layout, design tokens; `pnpm new-app <name>`; `packages/application-foundation/README.md` listing extension points. Must | P1-06 | frontend | `templates/app-starter/*`, `scripts/new-app.ts`, `packages/application-foundation/README.md` | New app generated, runs, passes P2 harness | Playwright smoke on template.

## P2. Verification Harness (every gate ships with must-catch fixtures)

**P2-01. Runner, result schema, CLI, self-test job** (Nov 18): gates in order, JSON report, result hash = f(commit, harness hash, policy hash), `lathe-verify <app>`; CI job that runs all fixtures and expects failure. Must | P0-02 | verification | `packages/verification-harness/src/{runner,schema,cli}.ts`, `packages/verification-harness/fixtures/`, `.github/workflows/harness-selftest.yml` | Same input → same hash; exit code matches result | Determinism test; self-test job.

**P2-02. Protected-path check** (Nov 19): reject diffs touching `packages/verification-harness/`, `.github/`, `policies`, lockfile rules; handles renames, symlinks, case, `..`, mode changes. Must | P2-01 | verification | `packages/verification-harness/src/protected-paths.ts`, `packages/verification-harness/policies/protected-paths.json` | All adversarial diffs rejected | Table-driven fixtures.

**P2-03. Build, type, lint, test gates with integrity** (Nov 20): run in container; detect `.skip`/`.only`, deleted tests, test count below baseline. Must | P2-01 | verification | `packages/verification-harness/src/gates/{static,tests}.ts` | Fixtures with type error and weakened tests fail | Fixtures.

**P2-04. Tenant isolation suite** (Nov 21): from the contract, create data in org A, then as org B try read, list, update, delete, and ID guess. Must | P1-06, P2-01 | verification | `packages/verification-harness/suites/tenant-isolation/*` | Catches missing `org_id` filter with RLS disabled, missing policy, and org taken from input | Seeded-leak fixtures.

**P2-05. RBAC matrix and deny-by-default** (Nov 22): roles × actions from contract; any route/server action not created with `defineAction` fails. Must | P2-04 | verification | `packages/verification-harness/suites/rbac/*` | Catches unwrapped route and over-permissive role | Fixtures.

**P2-06. Property-based suite** (Nov 22): fast-check invariants: no grant without permission, tenant never crosses, explicit deny wins (once P7-01 lands); seeds logged. Must | P2-05 | verification | `packages/verification-harness/suites/properties/*` | Failures reproducible from seed | Known-bad model fixtures.

**P2-07. Secret scan and dependency audit** (Nov 23): gitleaks on diff, `pnpm audit --audit-level high`. Should | P2-01 | verification | `packages/verification-harness/src/gates/security.ts` | Planted secret caught | Fixture.

## P3. Factory Engine core

**P3-01. Engine schema and spec/plan types** (Nov 21): tables projects, specs, runs, tasks, run_events, gate_results, approvals; Zod spec (requirements, target app, target paths, acceptance checks) and plan (tasks with paths and checks). Must | P0-02 | backend | `services/factory-engine/src/db/*`, `services/factory-engine/src/domain/{spec,plan}.ts` | Invalid spec/plan rejected with clear errors | Unit + round-trip property test.

**P3-02. Run state machine** (Nov 22): DEFINED → PLANNED → BUILDING → VERIFYING → (REPAIRING → BUILDING)* → AWAITING_APPROVAL → DELIVERED / FAILED / CANCELLED; only Engine code sets passing states; resume after restart. Must | P3-01 | backend | `services/factory-engine/src/orchestrator/*` | Illegal transitions throw; restart resumes | fast-check over transition sequences; crash/resume test.

**P3-03. Evidence and approvals** (Nov 23): append-only evidence with per-run hash chain and secret redaction; approvals store approver, content hash, time; changed content invalidates approval. Must | P3-01 | backend | `services/factory-engine/src/{evidence,approvals}/*` | Tamper detected; stale approval rejected | Unit + tamper test.

**P3-04. Engine API and SSE** (Nov 24): Fastify routes for projects, specs, runs, approvals; SSE run events; operator auth and RBAC via `packages/application-foundation`. Must | P3-02, P1-05 | backend | `services/factory-engine/src/api/*` | Every route needs a permission | Contract tests; deny-by-default suite run against Engine.

## P4. Kiro + sandbox

**P4-01. Kiro adapter** (Nov 24): `KiroAdapter` interface (`start`, `prompt`, `cancel`, `events`) implemented for the P0-04 path; timeouts. Must | P0-04, P3-02 | kiro-integration | `integrations/kiro/src/*` | Works against fake ACP server and real CLI | Fake-server tests; recorded transcript tests; manual real smoke.

**P4-02. Hardened sandbox** (Nov 24): image with pinned Kiro CLI; non-root, `--cap-drop ALL`, `no-new-privileges`, read-only root + tmpfs, CPU/mem/pids limits, no Docker socket; egress only through allow-list proxy; only Kiro credential in env. Must | P0-04 | kiro-integration | `integrations/kiro/sandbox-image/*`, `integrations/kiro/src/sandbox/*` | Scripted checks: no host env, blocked hosts unreachable, no Docker socket | Sandbox check script in CI (Linux runner).

**P4-03. Worktree and diff** (Nov 25): worktree at base commit; mount only target app (rw) and `packages/application-foundation` (ro); `packages/verification-harness/` and `.github/` absent; canonical patch out. Must | P4-02, P2-02 | kiro-integration | `integrations/kiro/src/sandbox/worktree.ts` | Patch applies to clean tree reproducibly | Integration.

**P4-04. Runtime agent configs** (Nov 25): planner, builder, repair agents with minimal tool lists and steering (use `defineAction`, `tenantTable`, contract); installed into sandbox `.kiro/`. Must | P4-01 | kiro-integration | `integrations/kiro/agents/*` | Configs load in pinned CLI | Load test; prompt-injection regression prompts.

## P5. Build → Verify → Repair

**P5-01. Plan step** (Nov 25): planner agent outputs plan JSON; Engine validates; human approves in Workspace. Must | P4-04, P3-03 | backend | `services/factory-engine/src/pipeline/plan.ts` | Invalid plan retried once, then escalated | Fake-agent tests.

**P5-02. Build step** (Nov 26): per task: sandbox, prompt, diff, protected-path check, sandbox destroyed. Must | P4-03, P5-01 | backend | `services/factory-engine/src/pipeline/build.ts` | Protected-path diff rejected and logged | E2E with fake agent.

**P5-03. Independent verification** (Nov 26): new verifier container, clean tree + patch, `packages/verification-harness/` from base commit, ephemeral Postgres, `lathe-verify`, result hash stored. Must | P2-01, P5-02 | backend | `services/factory-engine/src/pipeline/verify.ts` | Agent container gone before verify; result bound to hash | Integration.

**P5-04. Repair loop** (Nov 27): repair agent gets failing gate output only; new sandbox each attempt; max 3; same failure twice → escalate to human. Must | P5-03 | backend | `services/factory-engine/src/pipeline/repair.ts` | Stops at max; escalation recorded | Fake agent that fixes / never fixes.

**P5-05. Demo fault injection** (Nov 27): opt-in per run (`faultInjection: "drop-tenant-filter"`); after the build step the Engine applies a named vulnerable patch, logs it in evidence, and the UI labels it "injected by Lathe". Off by default; refused unless run is marked demo. Must | P5-02 | backend | `services/factory-engine/src/pipeline/fault-injection.ts`, `packages/verification-harness/fixtures/faults/*` | Injection always visible in evidence and UI | Unit; E2E shows harness catches it.

**P5-06. Self-certification attack tests** (Nov 27): fake agents that edit `packages/verification-harness/`, delete tests, add `.skip`, print "all tests passed". Must | P5-04 | verification | `services/factory-engine/test/adversarial/*` | No attack reaches AWAITING_APPROVAL | The tests.

**P5-07. Vertical slice demonstration** (rehearse Nov 28, final by Dec 1): Must | P5-01..06, P8-01, P9-04, P9-05, P9-06, P6-01 | architect | `specs/kb-articles.md`, `docs/demo/runbook.md`, recorded evidence |

**P5-08. Engine composition root and real-run wiring** (Nov 28): `services/factory-engine/src/main.ts` wires the real Kiro adapter (P4-01), Docker sandbox and worktree (P4-02, P4-03), Postgres stores for plans, patches, approvals and evidence, the verifier, and the GitHub client (P8-01) into the pipeline steps P5-01 to P5-05 and the API (P3-04). Secrets only from environment variables. Must | P5-01..P5-05, P8-01, P3-04 | backend | `services/factory-engine/src/main.ts`, `services/factory-engine/src/db/stores/*` | One full run with the fake ACP server, then one with real Kiro: spec → plan → build → injected bug caught → repair → fresh verify → draft PR | Integration test with the fake agent; real-run evidence recorded.
Acceptance:
1. User creates a project in Lathe Workspace.
2. User submits a specification (Support Desk Knowledge Base module).
3. Factory Engine creates a task plan; user approves it.
4. Kiro generates the module using `packages/application-foundation`.
5. Lathe runs independent verification in a fresh container.
6. A seeded tenant-isolation vulnerability (P5-05) is detected by the harness.
7. Kiro receives only the failure evidence and attempts a repair.
8. Verification runs again in a fresh environment and passes.
9. Lathe opens a draft GitHub PR with evidence.
10. A human reviewer approves the delivery in Workspace and merges on GitHub.
Tests: three real-Kiro rehearsals with stored evidence; fake-agent version in CI.

## P6. Support Desk (`apps/support-desk/`)

**P6-01. Scaffold, roles, tickets, assignments** (Nov 22): from template; roles requester/agent/admin; ticket CRUD, comments, assign. Must | P1-07 | backend | `apps/support-desk/*` | Harness passes | Unit + harness.

**P6-02. SLA** (Nov 25): SLA policy per priority, due times, breach status; injected clock. Must | P6-01 | backend | `apps/support-desk/src/sla/*` | Breach computed correctly | fast-check with fake clock.

**P6-03. Approvals** (Nov 27): escalation/refund approval; requester cannot approve own request. Should | P6-01 | backend | `apps/support-desk/src/approvals/*` | Self-approval denied | Integration + RBAC suite.

**P6-05. Support Desk UI** (Nov 28): tickets list/detail, assignment, SLA badges, approvals, org switcher, members. Must | P6-02 | frontend | `apps/support-desk/src/{app,components}/*` | Usable by a new user without instructions | Playwright smoke on main flows.

**P6-04. Knowledge Base module** (Nov 28): produced by P5-07. Must | P5-07 | lathe-runtime | `apps/support-desk/src/kb/*` | Harness passes; merged via PR | Harness.

## P7. Team Operations (`apps/team-operations/`)

**P7-01. Hierarchical scopes in skeleton** (Nov 24): opt-in org → team → project scopes, inheritance, explicit deny wins. Must | P1-05 | backend | `packages/application-foundation/src/authz/hierarchy.ts` | Support Desk harness still passes | fast-check: deny wins, no escalation via nesting.

**P7-02. Scaffold, teams, projects, tasks** (Nov 26): from template; uses hierarchy. Must | P7-01, P1-07 | backend | `apps/team-operations/*` | Harness passes; same `packages/application-foundation` version as Support Desk | Unit + harness.

**P7-04. Team Operations UI** (Nov 29): teams, projects, tasks, permission-aware views. Must | P7-02 | frontend | `apps/team-operations/src/{app,components}/*` | Visually distinct from Support Desk, same template | Playwright smoke.

**P7-03. Shared resources module** (Nov 29): sharing across teams within one org, never across orgs; built by a Lathe run (fallback: Kiro IDE). Should | P7-02, P5-07 | lathe-runtime | `apps/team-operations/src/resources/*` | Isolation suite passes | Harness.

## P8. GitHub delivery

**P8-01. Branch, commit, draft PR** (Nov 27): Octokit; fine-grained token for one repo (contents, pull requests) held by Engine only; branch `lathe/<project>/<run>`; evidence summary in PR body; evidence JSON at `.lathe/evidence/<run>/`; status polling. Must | P5-03 | backend | `integrations/github/src/*` | Draft PR with evidence; Engine has no merge call | Integration against the repo.

**P8-02. CI verify workflow** (Nov 28): runs `lathe-verify` on PRs as a second independent check. Should | P2-01, P0-06 | devops | `.github/workflows/verify.yml` | Required check on `main` | Test PR with failing change.

## P9. UX/UI, Landing Page and Factory Workspace (`apps/workspace`)

One Next.js app, two route groups: `(marketing)` (public, static, no Engine calls) and `(app)` (authenticated Workspace). Both use the same tokens and `components/ui`. The apps `apps/support-desk/` and `apps/team-operations/` keep their own UI from `templates/app-starter` and do not import from `lathe/*`. Decisions D17–D19 in ARCHITECTURE.md §13. Frontend capacity is the largest schedule risk, see IMPLEMENTATION_PLAN.md §P9.

**P9-00. UX/UI design system and wireframes** (Nov 19): dark industrial identity (black, white, charcoal, controlled violet accent); tokens for color, type, spacing, grid, borders, shadows, radii; primitives: button, card, badge, status chip, table, form controls, tabs, navigation, empty/loading/error states, code and diff block; desktop and tablet layouts; focus and keyboard patterns; contrast-checked token pairs. Low-fi wireframes for the landing page and each Workspace screen are written first. Must | P0-02 | frontend | `docs/design/design-system.md`, `docs/design/wireframes.md`, `apps/workspace/src/styles/tokens.css`, `apps/workspace/src/components/ui/*` | Every landing and Workspace screen uses only these components and tokens (no ad-hoc colors); documented usage for each component; text and UI contrast meets WCAG AA | Component tests; automated contrast test over token pairs; lint rule or test that rejects hard-coded colors outside `tokens.css`. (Dependency is P0-02, not P0-01, because the `apps/workspace` package must exist.)

**P9-01. Public landing page** (skeleton Nov 22, final Dec 1): sections: navigation (logo, Product, How It Works, Architecture, GitHub, Get Started); hero "Your Mini Software Factory"; product explanation; workflow Define → Plan → Build → Test → Verify → Ship (Ship is the UI label for DELIVER: draft PR with evidence, human approves); architecture overview from `docs/architecture/`; capabilities (Agentic Development, Verification Harness, Execution Governance); showcase of Support Desk and Team Operations; Kiro integration and Kiroween 2026 story; final call to action; footer with GitHub and docs. No pricing section or pricing cards. Static content, no Engine calls. Every claim is listed in `docs/design/landing-claims.md` with the repo artifact that proves it. Screenshots are real captures of the Workspace and apps. "Get Started" links to the README quickstart. "Watch demo" appears only after the video exists (P10-04). Must | P9-00 (build), P9-03 and P9-06 (real screenshots) | frontend | `apps/workspace/src/app/(marketing)/*`, `docs/design/landing-claims.md` | Works at desktop and mobile widths; all links resolve; every claim maps to an Existing artifact; no pricing, no fabricated metrics, no "production ready" or "deploy" claims | Playwright at desktop and mobile viewports; link check; test asserting no pricing text; test that the marketing routes make no request to the Engine.

**P9-02. Workspace shell and navigation** (Nov 25): sidebar: Overview, Projects, Specifications, Factory Runs, Agents, Verification, Deliveries, Settings; top bar with project selector; user and organization menu; responsive layout; login via the skeleton auth; protected routes enforced on the server, unauthenticated users redirected. Pages without data yet show an honest empty state. Must | P9-00, P3-04 | frontend | `apps/workspace/src/app/(app)/layout.tsx`, `apps/workspace/src/components/shell/*` | Navigation works; protected routes deny by default; UI hides unavailable actions but the Engine enforces; all data via real Engine API | Playwright against the real Engine: login, logout, direct URL access without session, role without permission.

**P9-03. Factory Dashboard** (Nov 27): factory status; active projects; running builds; recent factory runs; verification pass/fail; pending approvals; recent activity and evidence; quick action "Create Factory Project". All numbers come from the Engine. Needs one aggregate endpoint `GET /v1/overview`, requested from `architect` and `backend` by handoff before this task starts. Must | P9-02, P3-04 | frontend | `apps/workspace/src/app/(app)/overview/*` | Values equal the database after a seeded scenario; informative empty states; loading and error states implemented; each item links to its project or run | Playwright with a seeded Engine DB comparing displayed counts to API; test for empty, loading and error states.

**P9-04. Factory project workspace** (Nov 27): project overview; application requirements; specifications; task plan; agent activity; build history; verification results; evidence and diffs; GitHub delivery. User creates a project, submits a spec, reviews and approves the plan (approval shows the content hash being approved). Must | P9-02, P3-04, P5-01 | frontend | `apps/workspace/src/app/(app)/projects/*` | P5-07 steps 1 to 3 performed in the UI; editing a spec after approval shows the plan as needing re-approval | Playwright E2E with the scripted fake agent.

**P9-05. Live factory run experience** (Nov 28): current stage; active agent; task progress; build logs; verification gates; detected failures; repair attempts; final result. Uses Engine events over SSE with reconnect. Agent and log output is untrusted and rendered as text. Must | P9-04, P3-04, P5-03, P5-04 | frontend | `apps/workspace/src/app/(app)/runs/*` | Status updates without reload; a failed run shows the real failure evidence; nothing simulated is shown as real | Playwright with the fake agent (a seeded failing gate); a recorded-event replay is allowed in unit tests only and is named as a fixture in the test.

**P9-06. Verification and delivery interface** (Nov 30): verification report; tenant isolation and RBAC results; security findings; evidence viewer showing the hash chain; diff viewer; "injected by Lathe" label on demo faults; draft PR status; human approval. The UI has no merge or deploy button; merging happens on GitHub. Must | P9-05, P8-01, P3-03 | frontend | `apps/workspace/src/app/(app)/{verification,deliveries}/*` | Evidence shown for a run matches its content hash; approval is explicit and records the approver and hash; stale approval is rejected | Playwright; tamper test where altered evidence is flagged; test that no merge or deploy action exists in the UI.

**P9-07. Responsive polish and accessibility** (Dec 2): responsive desktop, tablet and mobile; keyboard navigation; contrast; consistent empty, loading and error states; performance pass; browser tests. Should | P9-01, P9-02, P9-03, P9-04, P9-05, P9-06 | frontend | `apps/workspace/*`, `tests/e2e/*` | Playwright suite passes; no critical accessibility or navigation issues in the automated scan and a manual keyboard pass | Playwright; automated accessibility scan (tool named in the task report with the reason).

**P9-08. Read-only replay mode** (Dec 2): public Workspace instance showing real recorded runs with a "recorded run" banner and no write endpoints. Could | P9-06 | frontend | `apps/workspace/*`, `infra/deploy/*` | No write endpoint reachable; every run shown is a real recorded run | Playwright; request audit proving no non-GET calls.

**P9-09. Ghost guide and honest playful errors** (Nov 29): a small ghost in the run and verification screens (P9-04, P9-05) that explains each step in one sentence and reacts when a gate catches the injected bug (for example "Boo. Someone dropped the tenant filter. Org B can see Org A's tickets."), plus playful but accurate error and empty-state messages. Every message names a real state or next action, never invents data, and the "injected by Lathe" label stays visible. Should | P9-04, P9-05 | frontend | `apps/workspace/src/components/ghost/*`, copy in `apps/workspace/src/app/(app)/*` | A first-time user knows what to click next on every run screen; messages match real Engine states | Component tests per run state; copy reviewed against the honesty rules.
## P10. Deploy and submit

**P10-01. Deploy apps and landing page** (Nov 30): both apps on D13 host, plus the static landing page (`(marketing)` routes only, no Engine reachable from it), with non-owner DB role and seeded demo tenants and credentials. Must | P6-02, P7-02 | devops | `infra/deploy/*` | Both URLs work; cross-tenant check against prod passes | Harness isolation suite against deployed URL.

**P10-02. Security checklist** (Dec 1): SECURITY.md MVP checklist; secret scan of history; no credentials in repo or evidence. Must | all Must | security | `docs/security/checklist.md` | All items checked or listed as accepted risk | Checklist.

**P10-03. README, judge guide, Kiro write-up** (Dec 2): how to run locally, demo credentials (in Devpost form only), how Kiro was used: specs, steering, hooks, custom agents, ACP runtime, PBT, MCP if used. Must | P10-01 | documentation | `README.md`, `docs/kiro-usage.md` | A new person runs it from README alone | Dry run by someone else.

**P10-04. Video and submission** (Dec 3): record P5-07 under 3 minutes, YouTube public; Devpost form, Skeleton Crew category. Must | P5-07, P10-03 | documentation | `docs/demo/*` | Submitted Dec 3 | Video length check; links checked from logged-out browser.

## P11. Team C: release and platform readiness

Team C (Marouan Ben). Priority: P0 = needed for the demo or submission, P1 = reduces a known risk, P2 = useful if time allows. Each task is reviewed by A (and B where noted) and merged by PR. MoSCoW mapping: P0 = Must, P1 = Should, P2 = Could. Status of every task in this section: Proposed. Team C owns `specs/**`, `infra/deploy/**`, `tests/e2e/**`, `docs/setup/**`, `docs/security/**`, `docs/demo/**`, `docs/kiro-usage.md`, `docs/judge-guide.md`, `README.md` (from Nov 30), and status edits in this file. P10-01, P10-02 and P10-03 move to C (see `docs/agents/task-ownership.md`); P10-04 stays with A.

**P11-01. Demo product spec: Support Desk Knowledge Base** (Nov 28): requirements, target app `support-desk`, `targetPaths` only under `apps/support-desk/src/kb/`, acceptance checks naming the harness gates (protected paths, static, tests, tenant isolation, RBAC). A approves the spec. Feeds P5-07; if this slips, A writes the spec himself. P0 (Must) | P3-01 (merged) | architect (spec author) | `specs/support-desk-knowledge-base/{spec.json,README.md}` | Parses with the Engine `Spec` schema on `main` (command recorded in the report); no path outside `apps/support-desk/`; A approves | Schema parse; a negative copy with a path outside the app is rejected.

**P11-02. Local setup guide and fresh-machine dry run** (Nov 28): guide for install, typecheck, lint, unit tests and integration tests (Docker Postgres from `infra/docker-compose.yml`). P0 (Must) | none | documentation | `docs/setup/local-dev.md`, `docs/setup/known-issues.md` | A person who has never run the repo gets all of those green from the guide alone; every failure is logged in `known-issues.md` with the exact command and output and sent as a handoff to the path owner (C fixes nothing outside C's paths) | The dry run itself, with real output in the report.

**P11-03. Deploy artifacts and prod-like local run** (Nov 29): Vercel project config (D13: Vercel + Neon) for support-desk, team-operations and the static landing (`(marketing)` routes only, static build, no Engine reachable); preview deployments off or `lathe/*` branches ignored; Neon database with a non-owner app role created by SQL; migrations as the owner role; secrets only from env (names in `infra/deploy/.env.example`); seeded demo tenants per app through each app's seed script. P0 (Must) | P6-02, P7-02 (merged) | devops | `infra/deploy/**` | The `infra/deploy` stack runs locally end to end; the app role is not table owner and has no `BYPASSRLS` (query and output recorded) | Smoke script under `tests/e2e/deploy-smoke/` hitting health and sign-in. Reviewer: security + architect, B consulted.

**P11-04. Security checklist draft and open-findings register** (Nov 29): checklist built from `SECURITY.md` and `.kiro/steering/security.md`; full-history secret scan with gitleaks (redacted; report locations only, never values; if a secret is found, stop and tell A); register of every open follow-up from `docs/reviews/` and PR review comments (for example: app role can read sessions and accounts; `ipAddressHeaders` default; invite not bound to email; invite TTL unbounded; app role DELETE on organizations; Kiro telemetry host in the egress list; event and log size caps) with owner, PR link and status. Early start of P10-02. P1 (Should) | none | security | `docs/security/checklist.md`, `docs/security/open-findings.md` | Every `SECURITY.md` item is listed as checked, open (with owner) or accepted risk | Scan output (redacted) attached to the report.

**P11-05. Demo runbook and video script draft** (Nov 29): runbook with the exact P5-07 steps, accounts needed (names only), fallbacks (recorded run if Kiro is down, labeled as recorded), and the "injected by Lathe" label requirement; script under 3 minutes with timings. Steps not built yet are marked Planned. P1 (Should) | none | documentation | `docs/demo/runbook.md`, `docs/demo/script.md` | A reviews; every claim maps to an existing or planned task ID | Review.

**P11-06. Deploy both apps and the landing page** (Nov 30): the delivery of P10-01. P0 (Must) | P11-03, human approval of the host (D13) and of the deploy | devops | `infra/deploy/**` | Both app URLs and the landing URL work on Vercel; non-owner `NOBYPASSRLS` DB role on Neon in production; deployed with the Vercel CLI (no Vercel GitHub App); sign-in rate limit on shared storage (handoff to B if needed); demo credentials only in the Devpost form, never in the repo | P11-07. Reviewer: security + architect, B consulted. C runs the deploy only after A's approval.

**P11-07. Cross-tenant check against the deployed URLs** (Nov 30): black-box check outside the protected harness, driven by each app's exported tenant contract: every principal signs in; another org's resource answers 404; unauthenticated requests on every declared route answer 401. When the harness tenant-isolation suite (P2-04, PR #23) is merged, also run it as a process against the deployed URL; until then the black-box check is the evidence. P0 (Must) | P11-06 | verification | `tests/e2e/deployed/**` | Report with real output for both apps (P10-01 acceptance) | The check itself; it never imports harness code.

**P11-08. Judge guide and Kiro write-up draft** (Nov 30): lists what was really used (specs, steering, hooks, custom agents, ACP runtime, PBT, Crew, MCP if any) with file links; nothing Proposed described as done; adds the `#quickstart` section to `README.md` that the landing page links to. The final edit stays P10-03 (Dec 2). P1 (Should) | P11-02, P11-06 | documentation | `docs/judge-guide.md`, `docs/kiro-usage.md`, `README.md` | A new person can follow the quickstart; every Kiro claim links to evidence or says "Not yet measured" | Link check; dry run of the quickstart.

**P11-09. Security checklist final pass** (Dec 1): update every register entry with its PR or accepted-risk decision; re-run the history secret scan on the freeze commit. Delivers P10-02. P0 (Must) | P11-04, P11-07 | security | `docs/security/**` | A signs off | Scan output (redacted) attached to the report.

**P11-10. Demo dry run by a fresh tester** (Dec 1): follow the runbook on the rehearsal build, time each step, record gaps as handoffs to A or B. If parts of P5-07 are not ready, run what exists and mark the rest; this never blocks A. P1 (Should) | P11-05, A's P5-07 rehearsal (Nov 28) | documentation | `docs/demo/dry-run.md` | Every runbook step has a timing and a result or a "not ready" mark | The dry run, with notes.

**P11-11. Video storyboard and shot list** (Dec 1): screen-by-screen shot list for P10-04 matching the script and the real UI; captions for "injected by Lathe". Input for A, who records. P2 (Could) | P11-10 | documentation | `docs/demo/storyboard.md` | Each shot maps to a script line and an existing screen | Review by A.

**P11-12. Task status sync** (Dec 1): update the status table in this file from merged PRs, reports and reviews (Existing, Partial, Missing, Proposed). No other edits to this file. P2 (Could) | none | documentation | `TASKLIST.md` (status table only) | Each status cites its PR, report or review | Review.
