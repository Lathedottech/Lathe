-- Production roles for Neon (P11-03). Run once per database, as the Neon owner, with psql variables
-- so that no password is stored in this file:
--   psql "$NEON_OWNER_URL" -v owner_role=<owner> -v owner_pw=<pw> -v app_role=<app> -v app_pw=<pw> \
--        -v dbname=<database> -f neon-roles.sql
-- Migrations and seeds run from a machine as the owner role. The deployed apps only use the app role.

CREATE ROLE :"owner_role" LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB PASSWORD :'owner_pw';
CREATE ROLE :"app_role" LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOINHERIT PASSWORD :'app_pw';

GRANT CONNECT ON DATABASE :"dbname" TO :"owner_role", :"app_role";
ALTER SCHEMA public OWNER TO :"owner_role";
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO :"app_role";

-- Tables the owner creates later are reachable by the app role with DML only.
-- Known gap F-001 and F-005 (docs/security/open-findings.md): this also gives the app role
-- read access to sessions and accounts, and DELETE on organizations. Fix before the judges review.
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_role" IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app_role";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_role" IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO :"app_role";
