# KB Tenant-Scope Regression (human-owned)

Independent check of the Support Desk Knowledge Base module (`src/kb`, written by the Lathe
builder). This folder, `vitest.kb-scope.config.ts` and the harness policy that runs it come from
the trusted base commit. The builder may write only `apps/support-desk/src/kb`, so it cannot
change these checks. Decision record: `docs/adr/0008-mvp-verification-gates.md`.

What it checks:

- `coverage.test.ts`: every action exported by `src/kb` is listed in `manifest.ts` with the
  same permission, and every listed action exists. A new action without an entry fails.
- `rls.test.ts` (database with RLS on): `articles` has row level security enabled and forced,
  and its policy hides other organizations' rows from the app role.
- `scope.test.ts` (scratch database with RLS off): every KB action filters on the caller's
  organization by itself. With RLS off, a missing `orgId` filter returns or changes another
  organization's rows, and the test fails.

RLS is turned off only in the scratch database `lathe_rg_kb_scratch`, which the harness creates
on the verifier's throwaway Postgres for each run. `setup.ts` refuses any other database.
