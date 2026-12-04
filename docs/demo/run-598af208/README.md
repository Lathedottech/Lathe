# Run 598af208: stored evidence (read-only export)

Exported on Dec 4, 2026 from the local Engine database after the run finished. Nothing was edited. Secret scan of this folder: gitleaks, no leaks.

| File | Content |
|---|---|
| `run.json` | The run row: state `AWAITING_APPROVAL`, demo run, fault `drop-tenant-filter`, 2 repair attempts |
| `spec.json` | The approved specification (Support Desk Knowledge Base, version 3) |
| `evidence.json` | Every evidence entry (seq 0 to 32), each with the hash of the entry before it |
| `verification-reports.json` | The three verification reports, in the shape of the Engine API (contract C3) |
| `patches.json` | The build patch (with the fault injected by Lathe) and the two repair patches |

What the three reports show:

| # | Overall | Result hash | What happened |
|---|---|---|---|
| 1 | failed | `30ea7ba0…` | Static checks failed: TypeScript `TS18046` in Kiro's `src/kb/index.ts` (lines 75, 96, 115, 140). Tests not run. |
| 2 | failed | `505ec67a…` | Static checks passed. Tests failed: KB Tenant-Scope Regression, "listArticles as org a returned an org b article" (the injected fault). |
| 3 | passed | `0de15c2b…` | Protected paths, static checks and tests passed: 75 unit tests and 11 of 11 KB checks. |

In every report the gates tenant-isolation, rbac, properties and security are `deferred` (see [ADR 0008](../../adr/0008-mvp-verification-gates.md)). Deferred never counts as a pass.