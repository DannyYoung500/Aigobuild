-- Run against the linked Supabase database after applying migrations.
-- Uses plain SQL assertions so it does not require pgTAP to be installed.
DO $tests$
DECLARE
  exposed_table record;
BEGIN
  -- Every public application table must have RLS enabled and no anon table access.
  FOR exposed_table IN
    SELECT c.relname, c.relrowsecurity
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
  LOOP
    IF NOT exposed_table.relrowsecurity THEN
      RAISE EXCEPTION 'RLS is disabled on public.%', exposed_table.relname;
    END IF;
    IF has_table_privilege('anon', format('public.%I', exposed_table.relname), 'SELECT')
       OR has_table_privilege('anon', format('public.%I', exposed_table.relname), 'INSERT')
       OR has_table_privilege('anon', format('public.%I', exposed_table.relname), 'UPDATE')
       OR has_table_privilege('anon', format('public.%I', exposed_table.relname), 'DELETE')
       OR has_table_privilege('anon', format('public.%I', exposed_table.relname), 'TRUNCATE') THEN
      RAISE EXCEPTION 'anon has unexpected table privileges on public.%', exposed_table.relname;
    END IF;
  END LOOP;

  IF has_table_privilege('authenticated', 'public.projects', 'TRUNCATE')
     OR has_table_privilege('authenticated', 'public.projects', 'REFERENCES')
     OR has_table_privilege('authenticated', 'public.projects', 'TRIGGER') THEN
    RAISE EXCEPTION 'authenticated retains non-row-level project privileges';
  END IF;

  IF has_table_privilege('authenticated', 'public.usage_events', 'INSERT')
     OR has_table_privilege('authenticated', 'public.deployments', 'INSERT')
     OR has_table_privilege('authenticated', 'public.workspace_members', 'INSERT')
     OR has_table_privilege('authenticated', 'public.workspace_invitations', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.connected_services', 'INSERT')
     OR has_table_privilege('authenticated', 'public.custom_connectors', 'INSERT') THEN
    RAISE EXCEPTION 'authenticated can write server-managed records';
  END IF;

  IF has_column_privilege('authenticated', 'public.connected_services', 'encrypted_payload', 'SELECT')
     OR has_column_privilege('authenticated', 'public.custom_connectors', 'encrypted_secret', 'SELECT') THEN
    RAISE EXCEPTION 'credential-bearing connector columns are exposed';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.workspaces'::regclass
      AND tgname = 'workspaces_bootstrap_owner'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'workspace owner bootstrap trigger is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.project_files'::regclass
      AND tgname = 'project_files_prevent_reassignment'
      AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.project_messages'::regclass
      AND tgname = 'project_messages_prevent_reassignment'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'project content reassignment protection is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'project_files'
      AND policyname = 'project_files_select_project_access'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'project_messages'
      AND policyname = 'project_messages_select_project_access'
  ) THEN
    RAISE EXCEPTION 'collaborative project read policies are missing';
  END IF;

  -- New objects created by the postgres migration owner must not inherit
  -- Data API privileges for anon/authenticated.
  IF EXISTS (
    SELECT 1
    FROM pg_default_acl d
    CROSS JOIN LATERAL aclexplode(d.defaclacl) a
    WHERE d.defaclrole = 'postgres'::regrole
      AND d.defaclnamespace = 'public'::regnamespace
      AND a.grantee IN ('anon'::regrole, 'authenticated'::regrole)
      AND (
        (d.defaclobjtype = 'r' AND a.privilege_type IN
          ('SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'))
        OR (d.defaclobjtype = 'S' AND a.privilege_type IN ('USAGE','SELECT','UPDATE'))
        OR (d.defaclobjtype = 'f' AND a.privilege_type = 'EXECUTE')
      )
  ) THEN
    RAISE EXCEPTION 'postgres default privileges expose new public objects to Data API roles';
  END IF;

  -- Foreign-key columns used by authorization and workspace lookups must be indexed.
  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ('connected_services','created_by'),
      ('custom_connectors','created_by'),
      ('custom_connectors','workspace_id'),
      ('deployments','created_by'),
      ('deployments','workspace_id'),
      ('project_access','project_id'),
      ('project_messages','owner_id'),
      ('usage_events','workspace_id'),
      ('workspace_activity','actor_id'),
      ('workspace_invitations','invited_by'),
      ('workspace_invitations','workspace_id'),
      ('workspace_members','user_id'),
      ('workspaces','owner_id')
    ) AS required(table_name, column_name)
    WHERE NOT EXISTS (
      SELECT 1
      FROM pg_index i
      JOIN pg_class t ON t.oid = i.indrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(i.indkey)
      WHERE n.nspname = 'public'
        AND t.relname = required.table_name
        AND a.attname = required.column_name
        AND i.indisvalid
    )
  ) THEN
    RAISE EXCEPTION 'One or more required foreign-key indexes are missing';
  END IF;

  IF (
    SELECT count(*) FROM pg_policies
    WHERE schemaname='public'
      AND tablename='project_access'
      AND cmd='SELECT'
      AND roles @> ARRAY['authenticated']::name[]
  ) <> 1 THEN
    RAISE EXCEPTION 'project_access should have one authenticated SELECT policy';
  END IF;

END;
$tests$;

SELECT 'AigoBuild Supabase security assertions passed.' AS result;
