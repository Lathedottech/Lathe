# How we used Kiro in Lathe (draft for Devpost and the README)

Status: draft, prepared by A for P11-08 and P10-03. Before publishing, check every item in "Before publishing" at the end. Describe only what works at submission time.

Lathe is a Kiro-powered mini software factory. Kiro agents plan, build and repair features in locked-down sandboxes. The Factory Engine checks every change independently, and a human approves the pull request, so the agent never grades its own work.

## 1. Building Lathe with Kiro

- **Specs** (`.kiro/specs/`): architecture, requirements and implementation tasks, including bugfix specs that turned review findings into tests that fail before the fix and pass after it.
- **Steering** (`.kiro/steering/`): persistent project rules for product scope, architecture and dependency boundaries, security (deny by default, tenant isolation, agent boundaries, secrets), testing and the agent workflow.
- **Hooks** (`.kiro/hooks/`): a save hook that runs typecheck and tests for the changed package, and a warning hook when someone edits protected paths such as the verification harness, CI or the contracts. The hooks are advisory; enforcement is CODEOWNERS and the Engine's protected-path gate.
- **Custom agents:** a dev-time team in `.kiro/agents/` (architect, backend, frontend, verification, security, Kiro integration, devops, documentation), each limited to the paths it owns, plus the runtime configs for the Planner, Builder and Repair agents in `integrations/kiro/agents/`.
- **Property-based testing** (fast-check): run state machine transitions, secret redaction, the agent permission policy, and tenant-isolation and RBAC properties in the verification harness.

## 2. Kiro as a runtime engineering agent

The Factory Engine drives Kiro CLI through the Agent Client Protocol (`kiro-cli acp`) inside a hardened container: non-root, all capabilities dropped, read-only root file system, resource limits, no Docker socket, and network egress only to Kiro's own hosts. Runtime sessions start with no MCP servers and no shell commands, and each agent can write only inside the target app.

Kiro works in three roles:

- **Planner:** turns a feature specification into an implementation plan. The Engine validates the plan, and a human approves it before any code is written.
- **Builder:** implements the approved plan in a fresh sandbox per task.
- **Repair:** receives only the failing gate results and attempts a fix in a new sandbox, at most three times.

The Engine owns the workflow: it starts and destroys sandboxes, checks every patch against protected paths, and is the only component that can record a passing result.

## 3. Independent verification: the core use case

An agent should not certify its own work. We show this with a controlled tenant-isolation scenario:

1. Lathe gives Kiro a feature specification (a Knowledge Base module for the Support Desk app).
2. Kiro's Planner proposes a plan, and a human approves it.
3. Kiro's Builder implements it in an isolated sandbox.
4. Lathe, not Kiro, injects a clearly labeled tenant-isolation bug after the build. This happens only on runs marked as demo, and the evidence and UI show "injected by Lathe".
5. A fresh verifier container runs deterministic gates that Kiro cannot modify. The harness comes from the trusted base commit, not from the agent's changes. The tenant-isolation gate catches the bug.
6. Kiro's Repair role receives only the failure evidence and fixes the issue.
7. Lathe verifies again in a new container. When every gate passes, a human approves delivery, and Lathe opens a draft pull request with the evidence. A human reviews and merges it. Lathe never merges.

**The key principle: Kiro builds and repairs. Lathe independently verifies. A human approves.**

## 4. Why Kiro matters

In Lathe, Kiro is more than a code generator. Specs, steering, hooks and custom agents let us structure the engineering work, and ACP lets the Engine run Kiro as a controlled agent inside a software factory, where building is separated from verification and human approval.

Our goal is not to let an AI agent build software faster at any cost. It is to make AI-driven software development more verifiable, controlled and trustworthy.

## Before publishing

- [ ] The full flow in section 3 ran with real Kiro (not the fake ACP server), and the recorded run ID is kept.
- [ ] The hooks PR (#27) is merged and both hooks were seen firing in the Kiro IDE; otherwise reword the hooks line.
- [ ] Every path named above exists on `main`.
- [ ] Kiro Crew is mentioned only if it was really used to run the agent team.
- [ ] "Built With" on Devpost lists Kiro.