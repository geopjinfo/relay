-- Up Migration
-- D-3455. Plan limits and billing state that could drift from what the plan allows.
-- SSO sign-in (0172) added people to an org past its plan's members limit: the join and the
-- create now answer 'plan_full' when the person would be one more than the limit allows, checked
-- under the same workspace member lock the join already holds.
-- The worker's AI spend check (0182) read the base plan alone, so an operator's override never
-- capped a step, and it summed run-step spend alone, so operator-key calls outside runs
-- (ai_operator_usage, 0180) that the usage page shows never counted against the limit.
SET lock_timeout = '5s';

DO $$
BEGIN
  -- Whether one more person would pass the org's members limit, read as the plan gate reads it:
  -- the operator's override wins key by key, an explicit null lifts the limit, no plan row is no
  -- limit. A stored limit that isn't a whole number answers full, never unlimited. People count
  -- as relay_plan_usage('members') counts them. Called only from the owner's functions below.
  EXECUTE format($f$
    CREATE FUNCTION relay_org_members_full(p_org_id text) RETURNS boolean
      LANGUAGE plpgsql STABLE SET search_path = pg_catalog, %I, pg_temp
    AS $body$
    DECLARE
      v_raw jsonb;
    BEGIN
      SELECT (p.limits || coalesce(p.limits_override, '{}'::jsonb)) -> 'members' INTO v_raw
        FROM org_plans p WHERE p.org_id = p_org_id;
      IF v_raw IS NULL OR jsonb_typeof(v_raw) = 'null' THEN
        RETURN false;
      END IF;
      IF jsonb_typeof(v_raw) <> 'number' OR NOT (v_raw #>> '{}') ~ '^[0-9]{1,18}$' THEN
        RETURN true;
      END IF;
      RETURN (SELECT count(*) FROM (
                SELECT user_id FROM org_memberships WHERE org_id = p_org_id
                UNION
                SELECT m.user_id FROM workspace_memberships m
                  JOIN workspaces w ON w.id = m.workspace_id
                 WHERE w.org_id = p_org_id) people) >= (v_raw #>> '{}')::bigint;
    END
    $body$
  $f$, current_schema());

  -- As 0172, plus the members limit for someone the org doesn't count yet.
  EXECUTE format($f$
    CREATE OR REPLACE FUNCTION relay_sso_join(p_user text, p_org_id text, p_domain text) RETURNS text
      LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, %I, pg_temp
    AS $body$
    DECLARE
      v_ws text := relay_sso_workspace(p_org_id);
      v_org_role text;
      v_role text;
    BEGIN
      IF v_ws IS NULL THEN
        RETURN 'no_workspace';
      END IF;
      PERFORM pg_advisory_xact_lock(hashtextextended('relay.members:' || v_ws, 0));
      PERFORM 1 FROM users WHERE id = p_user FOR NO KEY UPDATE;
      SELECT role INTO v_org_role FROM org_memberships
       WHERE user_id = p_user AND org_id = p_org_id FOR SHARE;
      v_role := relay_sso_join_role_locked(p_org_id, p_domain);
      IF v_role IS NULL THEN
        RETURN 'not_configured';
      END IF;
      IF v_org_role IN ('owner', 'admin') OR EXISTS (
        SELECT 1 FROM workspace_memberships m
          JOIN workspaces w ON w.id = m.workspace_id AND w.org_id = p_org_id
         WHERE m.user_id = p_user AND m.role IN ('owner', 'admin')
      ) THEN
        RETURN 'manager';
      END IF;
      IF v_org_role IS NOT NULL THEN
        RETURN 'member';
      END IF;
      IF NOT relay_sso_workspace_locked(v_ws) THEN
        RETURN 'no_workspace';
      END IF;
      -- Someone reached through a workspace role already counts, so taking the org role adds
      -- nobody to the limit.
      IF NOT EXISTS (SELECT 1 FROM workspace_memberships m
                       JOIN workspaces w ON w.id = m.workspace_id AND w.org_id = p_org_id
                      WHERE m.user_id = p_user)
         AND relay_org_members_full(p_org_id) THEN
        RETURN 'plan_full';
      END IF;
      INSERT INTO org_memberships (user_id, org_id, role) VALUES (p_user, p_org_id, 'member');
      INSERT INTO workspace_memberships (workspace_id, user_id, role)
      VALUES (v_ws, p_user, v_role)
      ON CONFLICT DO NOTHING;
      UPDATE users SET last_workspace_id = v_ws WHERE id = p_user;
      RETURN 'joined';
    END
    $body$
  $f$, current_schema());

  EXECUTE format($f$
    CREATE OR REPLACE FUNCTION relay_sso_create_user(
      p_user text, p_email text, p_name text, p_org_id text, p_domain text
    ) RETURNS text
      LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, %I, pg_temp
    AS $body$
    DECLARE
      v_ws text := relay_sso_workspace(p_org_id);
      v_role text;
    BEGIN
      IF split_part(lower(p_email), '@', 2) IS DISTINCT FROM lower(p_domain) THEN
        RETURN 'not_configured';
      END IF;
      IF v_ws IS NULL THEN
        RETURN 'no_workspace';
      END IF;
      PERFORM pg_advisory_xact_lock(hashtextextended('relay.members:' || v_ws, 0));
      v_role := relay_sso_join_role_locked(p_org_id, p_domain);
      IF v_role IS NULL THEN
        RETURN 'not_configured';
      END IF;
      IF NOT relay_sso_workspace_locked(v_ws) THEN
        RETURN 'no_workspace';
      END IF;
      IF relay_org_members_full(p_org_id) THEN
        RETURN 'plan_full';
      END IF;
      INSERT INTO users (id, email, display_name, last_workspace_id)
      VALUES (p_user, p_email, p_name, v_ws)
      ON CONFLICT ((lower(email))) DO NOTHING;
      IF NOT FOUND THEN
        RETURN 'email_taken';
      END IF;
      INSERT INTO org_memberships (user_id, org_id, role) VALUES (p_user, p_org_id, 'member');
      INSERT INTO workspace_memberships (workspace_id, user_id, role) VALUES (v_ws, p_user, v_role);
      RETURN 'created';
    END
    $body$
  $f$, current_schema());

  -- As 0182, with the effective limit and off-run operator spend.
  EXECUTE format($f$
    CREATE OR REPLACE FUNCTION relay_plan_ai_spend(
      p_workspace_id text, p_run_id text, p_step_seq integer, p_attempt integer)
      RETURNS TABLE (readable boolean, plan_limit bigint, spent bigint, held bigint)
      LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, %I, pg_temp
    AS $body$
    DECLARE
      v_org text;
      v_raw jsonb;
      v_limit bigint;
      v_month timestamptz := date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
    BEGIN
      IF p_workspace_id IS DISTINCT FROM current_setting('relay.workspace_id', true) THEN
        RAISE EXCEPTION 'relay_plan_ai_spend: %% is not the transaction''s workspace', p_workspace_id
          USING ERRCODE = '42501';
      END IF;
      -- The override wins key by key, an explicit null included, as org-plan-repository reads it.
      SELECT w.org_id,
             (p.limits || coalesce(p.limits_override, '{}'::jsonb)) -> 'ai_spend_micros_per_month'
        INTO v_org, v_raw
        FROM workspaces w LEFT JOIN org_plans p ON p.org_id = w.org_id
       WHERE w.id = p_workspace_id;
      IF v_raw IS NULL OR jsonb_typeof(v_raw) = 'null' THEN
        RETURN;
      END IF;
      IF jsonb_typeof(v_raw) <> 'number' OR NOT (v_raw #>> '{}') ~ '^[0-9]{1,18}$' THEN
        RETURN QUERY SELECT false, NULL::bigint, NULL::bigint, NULL::bigint;
        RETURN;
      END IF;
      v_limit := (v_raw #>> '{}')::bigint;
      PERFORM pg_advisory_xact_lock(hashtextextended('relay.ai_plan_holds:' || v_org, 0));
      RETURN QUERY
        SELECT true, v_limit,
          (SELECT coalesce(sum(l.cost_micros), 0)::bigint
             FROM workspaces w JOIN ai_cost_ledger l ON l.workspace_id = w.id
            WHERE w.org_id = v_org AND l.created_at >= v_month AND l.operator_key)
          -- Calls outside runs are booked only on the operator's key (0180).
          + (SELECT coalesce(sum(o.cost_micros), 0)::bigint
               FROM workspaces w JOIN ai_operator_usage o ON o.workspace_id = w.id
              WHERE w.org_id = v_org AND o.created_at >= v_month),
          (SELECT coalesce(sum(h.hold_micros), 0)::bigint
             FROM workspaces w JOIN ai_budget_holds h ON h.workspace_id = w.id
            WHERE w.org_id = v_org AND h.plan_hold AND h.expires_at > now()
              AND NOT (h.run_id = p_run_id AND h.step_seq = p_step_seq
                       AND h.attempt = p_attempt));
    END
    $body$
  $f$, current_schema());
END
$$;
REVOKE ALL ON FUNCTION relay_org_members_full(text) FROM PUBLIC;
