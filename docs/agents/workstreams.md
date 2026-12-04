# Workstreams and dependency-aware parallel execution

Status: Proposed. Dates are from TASKLIST.md. Owners and reviewers: [task-ownership.md](task-ownership.md).

## Dependency diagram

```mermaid
flowchart TD
  subgraph W0[W0 Setup - serial, Nov 15-17]
    P001[P0-01 repo init - devops]
    P002[P0-02 lean monorepo - devops]
    P006[P0-06 CI + CODEOWNERS - devops]
    P003[P0-03 ADRs D1-D6 - architect]
    P005[P0-05 steering, hooks, specs - architect]
    P008[P0-08 agent team - architect]
    P001 --> P002 --> P006
  end
  H0{{Gate G0: human approves team + ADRs}}
  W0 --> H0

  subgraph W1[W1 Interfaces and feasibility, Nov 16-18]
    P004[P0-04 Kiro go/no-go - kiro-integration]
    P007[P0-07 contracts C1-C4 - architect]
  end
  H0 --> W1
  G1{{Gate G1: contracts frozen + Kiro path chosen}}
  W1 --> G1

  subgraph W2[W2 Parallel tracks, Nov 18-25]
    direction LR
    subgraph TRA[Track A Skeleton]
      P101[P1-01..05 core - backend] --> P106[P1-06 tenant contract final - architect]
      P106 --> P107[P1-07 template - frontend]
    end
    subgraph TRB[Track B Harness]
      P201[P2-01..03 runner and gates - verification] --> P204[P2-04..07 suites - verification]
    end
    subgraph TRC[Track C Kiro runtime]
      P401[P4-01 adapter + fake ACP server] --> P402[P4-02 sandbox]
      P402 --> P403[P4-03 worktree + diff] --> P404[P4-04 agent configs]
    end
    subgraph TRD[Track D Engine core]
      P301[P3-01..03 schema, state machine, evidence - backend] --> P304[P3-04 API + SSE]
    end
  end
  G1 --> W2
  P900[P9-00 design system + wireframes - frontend]
  G1 --> P900
  P900 --> P901
  P900 --> P901L
  P101 -. real skeleton replaces fixture app .-> P204
  P304 -. API contract C4 .-> P901

  G2{{Gate G2: component integration: harness passes template app, fake-agent run walks all states, Kiro returns a diff}}
  W2 --> G2

  subgraph W3[W3 Apps and Workspace shell, Nov 20-26]
    P601[P6-01..03 Support Desk domain - backend]
    P701[P7-01..02 hierarchy + Team Ops - backend]
    P901[P9-02..04 Workspace shell, dashboard, project views - frontend]
  end
  G1 --> P601
  P107 --> P601
  P101 --> P701
  P304 --> P901
  G2 --> W3

  subgraph W4[W4 Integration, Nov 25-29]
    P501[P5-01..04 plan, build, verify, repair - backend]
    P505[P5-05 fault injection - backend]
    P506[P5-06 adversarial tests - verification]
    P801[P8-01 delivery - backend]
    P802[P8-02 CI verify workflow - devops]
    P605[P6-05 Support Desk UI - frontend]
    P704[P7-04 Team Ops UI - frontend]
  end
  G2 --> W4
  P204 --> P501
  P404 --> P501
  P501 --> P506
  P501 --> P505
  P501 --> P801

  G3{{Gate G3: P5-07 rehearsal passes with real Kiro}}
  W4 --> G3
  W3 --> G3

  subgraph W5[W5 Demo and polish, Nov 28-Dec 2]
    P507[P5-07 vertical slice - architect leads, all support]
    P604[P6-04 KB module via Lathe]
    P703[P7-03 shared resources via Lathe]
    P902[P9-05..06 live run, verification, delivery UI - frontend]
    P901L[P9-01 landing page, claims audit - frontend]
    P907[P9-07 responsive + accessibility - frontend]
  end
  G3 --> W5
  F{{Dec 1 Feature freeze}}
  W5 --> F

  subgraph W6[W6 Ship, Nov 30-Dec 3]
    P1001[P10-01 deploy - devops]
    P1002[P10-02 security checklist - security]
    P1003[P10-03 README + Kiro write-up - documentation]
    P1004[P10-04 video script + submission - documentation + human]
  end
  F --> W6
```

## Waves and gates

| Wave | Dates | Parallel tracks (disjoint paths) | Exit gate |
|---|---|---|---|
| W0 | Nov 15–17 | devops scaffold; architect ADRs, steering, agents | G0: human approves agent team and ADRs D1–D6; CI green on empty packages |
| W1 | Nov 16–18 | kiro-integration spike ∥ architect contracts | G1 (Nov 17–18): Kiro path chosen with evidence; contracts C1–C4 frozen |
| W2 | Nov 18–25 | E design system P9-00 ∥ A skeleton (backend, frontend template) ∥ B harness (verification) ∥ C Kiro runtime (kiro-integration) ∥ D Engine core (backend) | G2: harness passes template app and fails every fixture; fake-agent run walks all states; Kiro returns a diff from the sandbox |
| W3 | Nov 20–26 | Support Desk domain ∥ hierarchy + Team Ops ∥ Workspace shell, dashboard, project views (P9-02..04) | Apps pass harness; Workspace shows real Engine data |
| W4 | Nov 25–29 | Pipeline ∥ delivery ∥ adversarial tests ∥ app UIs | G3: P5-07 rehearsal passes with real Kiro |
| W5 | Nov 28–Dec 2 | Demo ∥ Lathe-generated modules ∥ landing page and Workspace visual pass (P9-01, P9-10, A) and polish (P9-06, P9-07, B) ∥ A track: demo spec, runbook and script (P11-01, P11-05) ∥ B track: setup guide, deploy artifacts, checklist draft (P11-02, -03, -04, Nov 28–29) | Dec 1 feature freeze |
| W6 | Nov 30–Dec 3 | Deploy ∥ checklist ∥ docs ∥ video ∥ B track: deploy, deployed cross-tenant check, judge guide, checklist prep, storyboard, status sync (P11-06, -07, -08, -09, -11, -12, Nov 30–Dec 1) ∥ A track: demo dry run and feature testing (P11-10), checklist sign-off, video | Submitted by Dec 3 |

## What is safe to run in parallel

| Parallel pair | Why safe |
|---|---|
| backend (packages/application-foundation) ∥ backend (services/factory-engine) | Different paths. Share only frozen contracts |
| kiro-integration ∥ backend | Adapter contract C2 frozen; backend uses the fake adapter from kiro-integration |
| verification ∥ backend | Verification uses tenant contract C1 and a fixture app until the real skeleton exists |
| frontend (Workspace) ∥ backend (Engine API) | API contract C4 frozen; Workspace calls the real Engine in tests, so the Engine must reach a minimal API first (P3-04) |
| devops ∥ everyone | Owns separate files; dependency additions go through package owners |
| documentation ∥ everyone | Reads reports; writes only docs |
| P11 tasks of A ∥ P11 tasks of B | A's paths (`specs/**`, `docs/demo/**`) are disjoint from B's (`infra/deploy/**`, `tests/e2e/**`, `docs/setup/**`, `docs/security/**`, `docs/judge-guide.md`, `README.md`). P5-07 consumes the demo spec P11-01, which A writes
| security review ∥ next task of the author | Review verdicts gate the **merge** of a task, not the start of the next independent task |

## What must be serialized

| Serial pair | Reason |
|---|---|
| P0-01 → P0-02 → P0-06 | Repo, then scaffold, then CI |
| P0-07 (contracts) → every consumer | Interfaces first |
| P1-02 tenancy → P1-05 `defineAction` → P1-06 contract final → P2-04/05 suites on real skeleton | Each layer builds on the one below |
| P4-01 adapter → P4-02 sandbox → P4-03 worktree | Sandbox needs the adapter's process model |
| P5-03 verification step → P5-04 repair loop → P5-06 adversarial tests | Each step consumes the previous |
| Any change to a frozen contract | Handoff, architect approval, consumer acknowledgment, then edit |
| Edits to `pnpm-lock.yaml` | Generated. Re-run `pnpm install` after rebase |
| Any task touching `packages/verification-harness/` or `.github/` | Only the owner writes; others hand off |
| P11-06 deploy after human approval of the host (D13) and of the deploy | Agents and B never deploy without A's explicit approval |
| `README.md` edits | B only from Nov 30; before that, handoff to B. Others send handoffs after that |

## P11 sequencing
A: P11-01 and P11-05 on Nov 28–29, then P11-10 (needs P11-05 and the P5-07 rehearsal) on Dec 1. B: P11-02, P11-04 on Nov 28–29; P11-03 from Nov 29, then P11-06 → P11-07 → P11-09 (B prepares, A signs). P11-02 and P11-06 → P11-08. P11-05 (A) → P11-11 (B storyboard) → A records. P11-12 runs any time. The P11 tasks are not on the critical path; the critical path below is unchanged.

## Critical path

P0-02 → P0-07 → P1-02/05 → P1-06 → P2-04/05 → P5-03 → P5-04 → P5-07 → P10-04. Delay on this path moves the submission. P0-04 (Kiro spike) is an off-path risk that can change the whole plan, so it starts first.
