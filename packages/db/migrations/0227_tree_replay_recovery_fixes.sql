-- Up Migration
-- REQ-451, D-3495. The project tree guard runs AFTER each row: a BEFORE row trigger can't see its
-- own row or the rows later in the same statement, so one INSERT naming two projects as each
-- other's parent stored a loop. AFTER, the walks see every row the statement wrote. The function
-- is unchanged; its RETURN NEW is ignored there.
SET LOCAL lock_timeout = '5s';

DROP TRIGGER project_parent_guard ON projects;
CREATE TRIGGER project_parent_guard AFTER INSERT OR UPDATE OF parent_id ON projects
  FOR EACH ROW EXECUTE FUNCTION relay_project_parent_guard();
