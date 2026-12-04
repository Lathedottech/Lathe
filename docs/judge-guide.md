# Judge guide: how to check Lathe

Lathe is a mini software factory built with Kiro for Kiroween 2026 (Skeleton Crew). Kiro plans and builds a change. Lathe checks it with gates the agent cannot edit, sends failures back to Kiro as evidence, verifies the repair in a fresh container, and stops for a human before anything ships.

This page lists what you can check, where, and what is not done. Nothing here is described as working unless there is evidence for it.

## 1. Watch the demo (3 minutes)

The video shows one real run, `598af208`, recorded from the local Workspace. Video link: on the Devpost page.

## 2. Try the two apps built on the shared skeleton

Both apps run on the same foundation (`packages/application-foundation`): sign-in, organizations, roles and permissions, tenant isolation with Postgres row-level security, and an audit log.

| App | URL |
|---|---|
| Support Desk (tickets with priorities and SLA due times) | https://lathe-demo-support-desk.vercel.app |
| Team Operations (teams and the work they track) | https://lathe-demo-team-operations.vercel.app |
| Landing page | https://lathe-demo-workspace.vercel.app |

**Logins:** demo accounts are listed in the **Testing instructions** on the Devpost submission. They are never stored in this repository. The accounts belong to demo organizations with no real data.

What to try: sign in as a user of Org A, then as a user of Org B. Each sees only its own organization's records. A request without a session answers 401.

## 3. Check the real run's evidence

The Factory Engine runs on a trusted machine by design: it starts Docker sandboxes and holds the Kiro session, so it is not hosted publicly (see `.kiro/steering/product.md`, non-goals). Instead, the complete stored evidence of run `598af208` is exported, read-only, in [`docs/demo/run-598af208/`](demo/run-598af208/README.md):

1. **Plan:** Kiro's planner wrote one task for the module `apps/support-desk/src/kb`. A different person than the spec submitter approved it, bound to the plan's SHA-256 hash.
2. **Build:** Kiro's builder wrote the Knowledge Base module in a sandbox. Lathe allowed its file reads and writes and blocked every shell command.
3. **Fault:** Lathe removed the organization filter from one query, labeled `injected by Lathe`.
4. **Verification 1 failed:** TypeScript errors in Kiro's code, each with file and line.
5. **Repair 1:** Kiro fixed them from that evidence.
6. **Verification 2 failed:** the KB Tenant-Scope Regression caught the injected fault ("listArticles as org a returned an org b article"). It runs with row-level security switched off in a throwaway database, so the code must isolate tenants by itself. In production, row-level security still protects the data.
7. **Repair 2:** Kiro restored the filter.
8. **Verification 3 passed** in a fresh container: protected paths, static checks, tests (75 unit tests, 11 KB checks). Result hash `0de15c2b…`.
9. **Stop for a human:** the run waits in `AWAITING_APPROVAL`. Lathe never merges or deploys.

## 4. Read the code that makes this true

| Claim | Where |
|---|---|
| Gates the agent cannot edit | `packages/verification-harness/` (protected path), gate decisions in [ADR 0008](adr/0008-mvp-verification-gates.md) |
| KB Tenant-Scope Regression (human-owned) | `apps/support-desk/verification/kb-tenant-scope/` on the demo branch (see below) |
| Kiro over ACP in a hardened sandbox | `integrations/kiro/src/adapter.ts`, `integrations/kiro/src/sandbox/` |
| Plan and build steps | `services/factory-engine/src/pipeline/plan.ts`, `build.ts` |
| Shared skeleton and tenant isolation | `packages/application-foundation/`, `templates/app-starter/` |
| How Kiro was used to build Lathe | `.kiro/` (specs, steering, hooks, agents) and [docs/kiro-usage.md](kiro-usage.md) |

**Where the run's code lives.** The verify step, repair loop, fault injection and Engine composition root are in open pull requests [#45](https://github.com/Lathedottech/Lathe/pull/45) and [#53](https://github.com/Lathedottech/Lathe/pull/53), not on `main` yet. The run used the branch [`demo/p5-07-run`](https://github.com/Lathedottech/Lathe/tree/demo/p5-07-run), which is `main` plus those PRs and the fixes made during the real runs.

## 5. Status: what is done and what is not

| Part | Status |
|---|---|
| Skeleton, both apps, harness gates (protected paths, static, tests), Kiro adapter, sandbox, plan and build steps, Workspace, landing page | Merged on `main`, with tests |
| Verify, repair, fault injection, composition root | In review (#45, #53); ran for real in run `598af208` |
| KB Tenant-Scope Regression, deferred gate status (contract C3 v1.4) | On the demo branch; ran for real in run `598af208` |
| HTTP tenant-isolation, RBAC, property and security gates in live runs | **Deferred:** the suites exist and are tested on fixtures, but live runs need an app launcher that is not built |
| Draft pull request delivery from a live run | Built (`integrations/github`), not exercised in the recorded run: no GitHub token was set |
| Lathe-built Team Operations module | Not done |

Task-level status: [TASKLIST.md](../TASKLIST.md#status).