# Security checklist (MVP)

Draft for P11-04. Built from `SECURITY.md` and `.kiro/steering/security.md`. Status values:

- **Verified:** checked in this pass, with the evidence named in the row.
- **Open:** a gap found in the code, listed in `open-findings.md` with an ID.
- **Accepted:** an accepted risk in `SECURITY.md`, with the reason and the removal step.
- **Not verified:** not checked in this pass. A finding is not implied, but no evidence exists yet.

The checklist is a draft. A signs off in P11-09 and P10-02.

## Trust boundaries (`SECURITY.md` section 1 to 5)

| # | Boundary | Status | Evidence or finding |
|---|---|---|---|
| 1 | Operator to Workspace and Engine (authenticated, RBAC, TLS) | Not verified | Auth routes answer (P11-03 smoke check). RBAC and TLS not checked here. |
| 2 | Engine to agent sandbox | Verified | Agent flags in `integrations/kiro/src/sandbox/docker-args.ts`: non-root, `--cap-drop ALL`, `no-new-privileges`, `--read-only`, network `none` or proxy only. |
| 3 | Engine to verifier sandbox | Verified | `services/factory-engine/src/providers/verifier-sandboxes.ts`: same hardening flags. Live Docker test passed (P5-08 review). |
| 4 | Engine to GitHub and Kiro | Open | Kiro telemetry host is in the egress list: F-006. |
| 5 | Tenants of generated apps to each other | Verified | RLS enforced on all tenant tables in both app databases; app role is not owner and has no `BYPASSRLS` (P11-03 role check). Isolation suite not re-run. |

## Threats and controls (`SECURITY.md` threat table)

| Threat | Control | Status | Evidence or finding |
|---|---|---|---|
| Agent edits harness, policies or CI | Protected paths, path-deny, CODEOWNERS | Not verified | Path-deny code not checked in this pass. |
| Agent weakens or deletes tests | Conformance suites, test-count floors | Not verified | Gate code not checked in this pass. |
| Prompt injection | Data-not-instructions, no credentials in sandbox | Not verified | Sandbox env not checked beyond the flags above. |
| Credential exfiltration | No prod credentials in sandbox, egress allow-list | Open | Egress allow-list includes the Kiro telemetry host: F-006. Secret scan of history not run: see scan status below. |
| Sandbox escape | Hardening, no Docker socket | Verified | Flags above. `check-sandbox.ts` asserts the socket is absent. gVisor not used: accepted risk. |
| Malicious dependencies | Lockfile, pinned versions, audit gate | Not verified | `pnpm audit` not run in this pass. |
| Cross-tenant data access | RLS with FORCE, non-owner role, `SET LOCAL` | Open | Non-owner role verified. App role can read `sessions` and `accounts` through default privileges: F-001. App role has DELETE on `organizations`: F-005. |
| Privilege escalation | Deny-by-default `can()`, permission on each handler | Not verified | Not checked in this pass. |
| Tampered evidence | Append-only store, hash chain | Not verified | Not checked in this pass. Audit tables revoke UPDATE and DELETE (`0001_initial.sql`). |
| Unapproved merge or deploy | No merge permission for the Engine, branch protection | Not verified | GitHub branch protection not checked. |
| Webhook spoofing | Signature and replay checks | Not verified | No webhook code found in this pass. Confirm the feature is out of MVP scope. |
| Runaway cost or loops | Budgets, repair limits, timeouts | Not verified | Not checked in this pass. |

## Rules (`SECURITY.md` rules section)

| Rule | Status | Evidence or finding |
|---|---|---|
| Secrets only in env or a secrets manager | Verified | `.env.example` in P11-03 has names only. The local stack takes values from the shell. |
| Logs are structured and redacted | Open | Event and log size caps not found: F-007. Redaction rules not checked in this pass. |
| GitHub App with minimum scopes, no personal tokens | Accepted | Fine-grained token for MVP (accepted risk below). |
| High-impact actions need a human | Not verified | Approval flow not checked in this pass. |
| No `--trust-all-tools` outside a sandbox | Not verified | Not checked in this pass. |

## Accepted risks for the MVP (`SECURITY.md` table)

| Risk | Status | Removed by |
|---|---|---|
| Fine-grained GitHub token instead of GitHub App | Accepted | Post-hackathon GitHub App |
| Docker isolation without gVisor | Accepted | Backlog sandbox ADR |
| No SAST | Accepted | Backlog |
| Kiro on the host if P0-04 lands on path D | Accepted, only if path D is used. Not the case in the current P5-08 code path. | Container path once supported |
| Demo fault injection exists in Engine code | Accepted, opt-in, refused for non-demo runs (see P5-08 report). | Compile out after the hackathon |

## Reviews still open

| Item | Status | Source |
|---|---|---|
| ADR 0004 (Postgres RLS) and ADR 0006 (Docker sandbox) need a `security` review before implementation is final | Open: F-009 | `docs/reviews/P0-03-human.md` |
| Kiro terms of use and rate limits for automated use are not confirmed | Open: F-010 | `docs/reviews/ADR-0003-human.md` |
| P0-02 condition C1 (roles check with `pg_roles`) | Closed by P11-03 local run, to be confirmed by A | `docs/reviews/P0-02-architect.md` |

## Secret scan

Full-history scan with gitleaks `zricethezav/gitleaks:latest`, run read-only on the local clone, all refs (`--log-opts="--all"`), with `--redact`:

- Command: `docker run --rm -v "C:\Users\Bg\Lathe:/repo:ro" -w /repo zricethezav/gitleaks:latest detect --source /repo --log-opts="--all" --redact --no-banner`
- Result: `138 commits scanned`, `~3.72 MB`, `no leaks found`, exit 0.
- Scope: the refs in the local clone. A branch that exists only on GitHub and was never fetched is not covered. Re-run on the freeze commit in P11-09.
