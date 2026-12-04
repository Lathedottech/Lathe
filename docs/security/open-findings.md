# Open findings register

Draft for P11-04. Each row is a follow-up from `docs/reviews/` or a PR review comment, or a gap found while building the checklist. Status: **Open**, **Accepted** (with reason), or **Closed** (with evidence). A signs off in P11-09.

Owner: the person or agent role that can fix it. PR links are added when the fix is opened.

| ID | Finding | Evidence | Severity | Owner | PR | Status |
|---|---|---|---|---|---|---|
| F-001 | The app role can read `sessions` and `accounts`. Default privileges give the app role SELECT, INSERT, UPDATE and DELETE on every table the owner creates. | `infra/postgres/init/roles.sql.in` (default privileges). Found in the P11-03 role check. | High | B (devops) and backend | not yet | Open |
| F-002 | `ipAddressHeaders` defaults to `x-forwarded-for`. Without a proxy that strips the header, a client can set its own IP. | `packages/application-foundation/src/auth/auth.ts:109` | Medium | B (backend) | not yet | Open |
| F-003 | An invitation is not bound to the email address it was sent to. Anyone with the link can accept it. | From PR review comments. Not re-verified in this pass. | High | B (backend) | not yet | Open, to verify |
| F-004 | The invitation TTL has no upper bound. The caller sets `ttlSeconds`, and the function only applies a default when it is missing. | `packages/application-foundation/src/orgs/orgs.ts:178-181` | Medium | B (backend) | not yet | Open |
| F-005 | The app role has DELETE on `organizations` through the default privileges. | `infra/postgres/init/roles.sql.in`. Only audit tables have a REVOKE. | Medium | B (devops) | not yet | Open |
| F-006 | The Kiro telemetry host `telemetry.us-east-1.kiro.dev` is in the sandbox egress allow-list. Decide: keep it as a documented accepted risk, or remove it. | `integrations/kiro/src/sandbox/egress-proxy.ts:14`, `docker-sandbox.ts:212` | Medium | A (Kiro decision) | not yet | Open |
| F-007 | No size cap found on events or log lines in the Engine code searched. | Search of `services/factory-engine/src` for size caps: only test generators matched. | Medium | B (backend) | not yet | Open, to verify |
| F-008 | Secret scan of the full git history. | gitleaks, all refs of the local clone: 138 commits, no leaks (see `checklist.md`). Re-run on the freeze commit in P11-09. | High until run | B (security) | not yet | Closed for the local clone on this date |
| F-009 | ADR 0004 (Postgres RLS) and ADR 0006 (Docker sandbox) need a `security` review before they are final. | `docs/reviews/P0-03-human.md` | High | security agent, A | not yet | Open |
| F-010 | Kiro terms of use and rate limits for automated use are not confirmed. Agents must not run unattended until A checks. | `docs/reviews/ADR-0003-human.md` | High | A | not yet | Open |
| F-011 | Condition C1 of P0-02 (roles check with `pg_roles`) was not verified at the time of review. | `docs/reviews/P0-02-architect.md` | Low | B (devops) | not yet | Closed by the P11-03 local run (`pg_roles` shows `lathe_app` is not a superuser and has no `BYPASSRLS`). A to confirm. |

## Notes

- F-001 and F-005 come from the same default privileges. Fixing the grants in `roles.sql.in` closes both, but the app role may then need explicit grants for its real work. Test with the app before merge.
- F-003 is listed from PR comments that are not in the repository. Re-read those comments before marking it closed or accepted.
- F-007 is open because the search found no caps. A search does not prove there are none. Confirm in P11-09.

## Final pass (P11-09)

Freeze commit: \origin/main\ at \79e131\ (PR #66 merged). Secret scan: \gitleaks\ over all refs, 145 commits, no leaks, exit 0. The scan command is in \docs/security/checklist.md\.

Status after this pass. A signs off. Each open item needs a PR (a fix) or an accepted-risk decision by A.

| ID | Status now | Evidence | Disposition | Decision by |
|---|---|---|---|---|
| F-001 | Open | \
eon-roles.sql\ and \oles.sql.in\ give the app role SELECT on all tables by default, including \sessions\ and \ccounts\ | Fix the grants before the judges' review, or accept the risk in writing | A |
| F-002 | Open | \ipAddressHeaders\ default is \x-forwarded-for\ in \uth.ts\ (still on main) | Fix: default to none or to the platform header on Vercel | A (accept or fix) |
| F-003 | Not verified | From PR comments that are not in the repo. Not re-checked in this pass | Re-read the PR comments, then fix or accept | A |
| F-004 | Open | \	tlSeconds\ has no upper bound in \orgs.ts\ (still on main) | Fix: cap the TTL | A (accept or fix) |
| F-005 | Open | Default privileges grant DELETE on all tables, including \organizations\ | Fix with F-001 | A |
| F-006 | Open, decision | \	elemetry.us-east-1.kiro.dev\ in \egress-proxy.ts\ | Accept as a documented risk (Kiro needs it), or remove | A |
| F-007 | Not verified | No size caps found by search. A search does not prove the caps are missing | Confirm in code, or add caps | A |
| F-008 | Closed | \gitleaks\, all refs, 145 commits, no leaks (this pass) | Re-run on the final freeze commit before the submission | B |
| F-009 | Open, decision | ADR 0004 and 0006 need a \security\ review | Schedule the review, or record that the MVP accepts the ADRs as they are | A |
| F-010 | Open, decision | Kiro terms of use not confirmed | A confirms, or records the restriction (no unattended runs) | A |
| F-011 | Closed | Role check on Neon, both databases: \lathe_app\ not a superuser, no \BYPASSRLS\, owns no tables. Local run in P11-03 report | A confirms | A |

Accepted-risk decisions needed from A before submission: F-001 and F-005 (if not fixed), F-002, F-004, F-006, F-010. Record each with the reason in \SECURITY.md\ under "Accepted risks for the Kiroween MVP".

## Decisions recorded (A, in writing)

These decisions come from A's message to B. They are recorded here so the submission and the judge guide can cite them.

1. **Public Workspace (D13).** The full Workspace app is live on Vercel. D13 allows the landing page only. Before the submission, the landing-only setting must be on for the workspace project: \LATHE_LANDING_ONLY=1\ (set in Vercel, Production), with the landing follow-up (#70) merged and the project redeployed.
2. **Demo accounts on the live app URLs.** The seeded demo accounts can be reached on the live app URLs. This is accepted for the judges on the condition that the demo orgs hold no real data. The judge guide and the Devpost entry must say so in writing. Demo logins go only in the Devpost testing instructions, never in the repository.
3. **Database grants (F-001 and F-005).** Accepted for the MVP, with a follow-up task. Follow-up task ID: to be assigned by A.

Register status after these decisions:
- F-001: Accepted (MVP), follow-up task to be assigned by A.
- F-005: Accepted (MVP), follow-up task to be assigned by A.
- F-002, F-004, F-006, F-010: still open, awaiting A.
- Demo accounts on the live URLs: accepted with the condition above (new entry, see below).
