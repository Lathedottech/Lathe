-- P5-08: storage the pipeline steps and the API need and 1000/1001 do not have.
-- Same rules as 1000: org_id NOT NULL, RLS enabled and forced, composite same-org
-- foreign keys, evidence-like tables append-only for the app role.
-- Plan JSON as validated and hashed (content_sha256 is its hash).
ALTER TABLE plans ADD COLUMN plan_json jsonb;
-- User who started the run (separation of duties). NULL: the Engine started it.
ALTER TABLE runs ADD COLUMN started_by uuid REFERENCES users (id) ON DELETE RESTRICT;
CREATE FUNCTION runs_guard_started_by() RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.started_by IS DISTINCT FROM OLD.started_by THEN
    RAISE EXCEPTION 'runs: started_by is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER runs_guard_started_by
  BEFORE UPDATE ON runs
  FOR EACH ROW EXECUTE FUNCTION runs_guard_started_by();
REVOKE ALL ON FUNCTION runs_guard_started_by() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION runs_guard_started_by() TO :"app_role";
-- Patches produced by the build and repair steps. Every save is a new version;
-- the latest version is the current patch. Nothing is updated or deleted.
CREATE TABLE run_patches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations (id) ON DELETE RESTRICT,
  run_id uuid NOT NULL,
  version integer NOT NULL CHECK (version >= 1),
  base_commit text NOT NULL CHECK (base_commit ~ '^[a-f0-9]{40}$'),
  diff text NOT NULL,
  files text[] NOT NULL,
  sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT run_patches_run_id_version_unique UNIQUE (run_id, version),
  CONSTRAINT run_patches_run_fkey FOREIGN KEY (run_id, org_id) REFERENCES runs (id, org_id) ON DELETE RESTRICT
);
-- Evidence log with a per-run hash chain (task P3-03). `at` is the ISO string that was hashed.
CREATE TABLE evidence_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations (id) ON DELETE RESTRICT,
  run_id uuid NOT NULL,
  seq integer NOT NULL CHECK (seq >= 0),
  kind text NOT NULL CHECK (length(kind) BETWEEN 1 AND 100),
  payload jsonb NOT NULL,
  at text NOT NULL,
  prev_hash text NOT NULL CHECK (prev_hash ~ '^[a-f0-9]{64}$'),
  hash text NOT NULL CHECK (hash ~ '^[a-f0-9]{64}$'),
  CONSTRAINT evidence_entries_run_id_seq_unique UNIQUE (run_id, seq),
  CONSTRAINT evidence_entries_run_fkey FOREIGN KEY (run_id, org_id) REFERENCES runs (id, org_id) ON DELETE RESTRICT
);
ALTER TABLE run_patches ENABLE ROW LEVEL SECURITY;
ALTER TABLE run_patches FORCE ROW LEVEL SECURITY;
CREATE POLICY run_patches_tenant_isolation ON run_patches FOR ALL USING (org_id = app_current_org_id()) WITH CHECK (org_id = app_current_org_id());
ALTER TABLE evidence_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY evidence_entries_tenant_isolation ON evidence_entries FOR ALL USING (org_id = app_current_org_id()) WITH CHECK (org_id = app_current_org_id());
REVOKE UPDATE, DELETE ON TABLE run_patches FROM :"app_role";
REVOKE UPDATE, DELETE ON TABLE evidence_entries FROM :"app_role";

-- User who submitted the spec (separation of duties). Set once, never changed.
ALTER TABLE specs ADD COLUMN submitted_by uuid REFERENCES users (id) ON DELETE RESTRICT;
CREATE FUNCTION specs_guard_submitted_by() RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.submitted_by IS DISTINCT FROM OLD.submitted_by THEN
    RAISE EXCEPTION 'specs: submitted_by is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER specs_guard_submitted_by
  BEFORE UPDATE ON specs
  FOR EACH ROW EXECUTE FUNCTION specs_guard_submitted_by();
REVOKE ALL ON FUNCTION specs_guard_submitted_by() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION specs_guard_submitted_by() TO :"app_role";
