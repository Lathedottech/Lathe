-- Checks that the app role is not the table owner, has no BYPASSRLS, and that every tenant
-- table has row-level security enforced. Run with:
--   psql -U <superuser> -d <app database> -v app_role=<app role> -f verify-app-role.sql
-- Tenant tables are the ones with an org_id column. Auth tables (users, sessions, ...) are
-- global and are not listed.

SELECT rolname, rolsuper, rolbypassrls
FROM pg_roles
WHERE rolname = :'app_role';

-- Tables in public that the app role owns. Expected: 0.
SELECT count(*) AS tables_owned_by_app_role
FROM pg_tables
WHERE schemaname = 'public' AND tableowner = :'app_role';

-- Tenant tables without RLS enabled and forced. Expected: 0 rows.
SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
FROM pg_class c
JOIN information_schema.columns col
  ON col.table_schema = 'public' AND col.table_name = c.relname AND col.column_name = 'org_id'
WHERE c.relnamespace = 'public'::regnamespace
  AND c.relkind = 'r'
  AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity);

-- Tenant tables in total, to show the check covered something. Expected: more than 0.
SELECT count(DISTINCT col.table_name) AS tenant_tables
FROM information_schema.columns col
WHERE col.table_schema = 'public' AND col.column_name = 'org_id';
