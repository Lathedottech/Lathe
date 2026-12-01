# Local demo scripts

Local only. Run from PowerShell on Windows with Docker running, container `lathe-fix-pg`, the images `lathe/sandbox:p4-02` and `lathe/egress-proxy:p4-02`, and the Kiro login in volume `lathe-kiro-session`.

Run scripts with `powershell -NoProfile -ExecutionPolicy Bypass -File <script>` if script execution is disabled. The Engine serves Better Auth under `/auth/*` (`mountAuth` in `src/main.ts`). The session cookie is `Secure`: browsers accept it on `localhost`. Sign-in is rate limited, so do not retry it in a tight loop.

## Order

1. `setup.ps1` (once, idempotent). Creates database `lathe_demo`, migrates, seeds "Demo Org", three users and the project "Support Desk". If `LATHE_DEMO_PASSWORD` is unset it generates one and prints it once. Set it in the shell you use for step 4.
2. `start-engine.ps1` (own terminal). Engine on `127.0.0.1:4000`. Set `LATHE_GITHUB_TOKEN` in your environment first, or delivery fails with an authentication error.
3. `start-workspace.ps1` (own terminal). Workspace on `http://localhost:3000`, proxying `/auth` and `/v1` to the Engine.
4. `new-demo-run.ps1`. Submits `specs/support-desk-knowledge-base/spec.json`, has the plan approver approve the spec, creates a demo run with fault `drop-tenant-filter` and prints the run URL.
5. In the Workspace, sign in as `plan-approver@demo.test` and approve the plan.
6. Wait for build, verification (the injected bug is caught), repair and re-verification.
7. Sign in as `delivery-approver@demo.test` and approve delivery. The Engine then opens a draft PR.

## Accounts

| Account | Role | Used for |
|---|---|---|
| `submitter@demo.test` | operator | submits the spec, starts the run |
| `plan-approver@demo.test` | approver | approves the spec and the plan |
| `delivery-approver@demo.test` | approver | approves delivery |

Three accounts exist because the Engine enforces separation of duties: the author of a spec cannot approve its plan, and the person who started a run cannot approve its delivery. All share `LATHE_DEMO_PASSWORD`.

State (org id, session secret) is kept in `%LOCALAPPDATA%\lathe-demo`, outside the repository.
