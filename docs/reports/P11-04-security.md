# P11-04 report: security checklist draft and open-findings register

Author: Person B (fullstack), working as the security role for this task. A said yes to start in chat.
Branch: `task/P11-04-security-checklist`, from `origin/main` at `bd1ab26`.

## 1. Objective completed

**Completed as a draft.** The checklist covers every item of `SECURITY.md`, the register lists 11 findings, and the full-history secret scan ran with no leaks. A signs off in P11-09 and P10-02.

Not complete: several checklist rows are "Not verified", because this pass did not check them (listed in section 6).

## 2. Files created or modified

Created (untracked, not committed):
- `docs/security/checklist.md`
- `docs/security/open-findings.md`
- `docs/reports/P11-04-security.md` (this file)

No code changed.

## 3. Technical decisions

- **Status values in the checklist:** Verified, Open, Accepted, Not verified. Rejected: marking unchecked items as passed. A row is Verified only when the report names the evidence.
- **Register rows come from code, not only from the task text.** Each example from the task was checked against the code on `origin/main`. Rejected: copying the examples without checking. Three were confirmed (`ipAddressHeaders`, invitation TTL, app role `DELETE`), one was confirmed as a default grant (`sessions` and `accounts` readable), and the rest are marked "to verify".
- **Secret scan with gitleaks as a container.** Rejected: installing gitleaks on the machine. The image is pinned by tag `latest` and was used read-only on the clone.
- **Scan all refs (`--all`), not only `main`.** The first run covered `origin/main` only (96 commits, no leaks); the second covered all refs (138 commits, no leaks).

## 4. Tests executed

```
docker pull zricethezav/gitleaks:latest
docker run --rm -v "C:\Users\Bg\Lathe:/repo:ro" -w /repo zricethezav/gitleaks:latest detect --source /repo --log-opts="origin/main" --redact --no-banner --report-format json --report-path /tmp/gl.json
docker run --rm -v "C:\Users\Bg\Lathe:/repo:ro" -w /repo zricethezav/gitleaks:latest detect --source /repo --log-opts="--all" --redact --no-banner
```

Code checks (read-only searches on the worktree):
- `ipAddressHeaders` default: `packages/application-foundation/src/auth/auth.ts:109`.
- Invitation TTL: `packages/application-foundation/src/orgs/orgs.ts:178-181`.
- Default privileges: `infra/postgres/init/roles.sql.in`.
- Kiro telemetry host: `integrations/kiro/src/sandbox/egress-proxy.ts:14`.
- Size caps: searched `services/factory-engine/src` for `MAX_*BYTES`, `maxBytes`, `maxLength`, `MAX_*SIZE`.

## 5. Results

Secret scan, `origin/main`:
```
INF 96 commits scanned.
INF scanned ~2874911 bytes (2.87 MB) in 17.1s
INF no leaks found
exit 0
```

Secret scan, all refs of the local clone:
```
INF 138 commits scanned.
INF scanned ~3719247 bytes (3.72 MB) in 13.9s
INF no leaks found
exit 0
```

Register: 11 findings. F-008 (secret scan) is closed for the local clone. F-011 (P0-02 condition C1) is closed by the P11-03 role check, pending A's confirmation. The other nine are open.

Checklist: sections for trust boundaries, threats, rules, accepted risks and open reviews. Verified rows are the sandbox flags, the verifier flags, RLS and the non-owner role, and the secrets rule. Everything else is Open, Accepted or Not verified.

## 6. Remaining issues

- **Not verified in this pass:** `can()` deny-by-default, protected-path enforcement, gate tests, evidence hash chain, branch protection, budgets and timeouts, the human approval flow, `--trust-all-tools`, dependency audit (`pnpm audit`), and the RBAC matrix.
- **F-003 (invitation not bound to email)** comes from PR review comments that are not in the repo. It is not re-verified.
- **F-007 (no size caps)** is based on a search that found nothing. A search does not prove the caps are missing.
- **Scan scope:** the scan covers the local clone. Branches that exist only on GitHub and were never fetched are not covered. Re-run on the freeze commit in P11-09.
- **Findings with no owner decision:** F-006 (Kiro telemetry host) needs a decision. F-010 (Kiro terms of use) needs A.
- **No PR links yet** for any finding. The owners open them.

## 7. Dependencies or blockers

- A reviews the checklist and the register, and decides F-006 and F-010.
- B (backend) and B (devops) fix F-001 to F-005 and F-007, or accept them. Fixing F-001 and F-005 touches the same grants and needs testing with the app before merge.
- The `security` agent review of ADR 0004 and 0006 (F-009) is not done.

## 8. Recommended next task

Re-run the secret scan on the freeze commit and close the "not verified" rows with a real check (`pnpm audit`, the `can()` and RBAC tests, the protected-path test) before P11-09. Fix F-001 and F-005 first, because they touch the database grants that P11-03 verified.
