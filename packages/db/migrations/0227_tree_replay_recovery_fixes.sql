-- Up Migration
-- REQ-451, D-3495. The project tree guard runs AFTER each row: a BEFORE row trigger can't see its
-- own row or the rows later in the same statement, so one INSERT naming two projects as each
-- other's parent stored a loop. AFTER, the walks see every row the statement wrote. The function
-- is unchanged; its RETURN NEW is ignored there.
SET LOCAL lock_timeout = '5s';

DROP TRIGGER project_parent_guard ON projects;
CREATE TRIGGER project_parent_guard AFTER INSERT OR UPDATE OF parent_id ON projects
  FOR EACH ROW EXECUTE FUNCTION relay_project_parent_guard();

-- REQ-235. The request read (relay_run_events_workspace_after) pages one workspace's events by
-- (xact_id, id); run_events_position can't narrow to the workspace, so a quiet workspace's replay
-- walked every other workspace's events to fill a page. run_events_position stays for the relay.
-- On a large table, prebuild this exact index with CREATE INDEX CONCURRENTLY outside the
-- transactional migration runner (RUNBOOK "Indexes on a large table"); IF NOT EXISTS then skips it.
CREATE INDEX IF NOT EXISTS run_events_workspace_position
  ON run_events (workspace_id, xact_id, id);
-- A failed concurrent prebuild leaves an invalid index under this name, which IF NOT EXISTS
-- would skip: refuse to finish until it is valid and the expected shape.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_index i
    WHERE i.indexrelid = to_regclass('run_events_workspace_position')
      AND i.indrelid = to_regclass('run_events')
      AND i.indisvalid
      AND NOT i.indisunique
      AND pg_get_indexdef(i.indexrelid) LIKE '%ON %run_events USING btree (workspace_id, xact_id, id)'
  ) THEN
    RAISE EXCEPTION 'run_events_workspace_position is missing, invalid or not the expected definition; drop it and rebuild it (RUNBOOK "Indexes on a large table")';
  END IF;
END
$$;
