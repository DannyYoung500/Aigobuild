-- AigoBuild Supabase security hardening.
-- Applied to project yxsqkngzsuoqxirhgnqg on 2026-12-26.

REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.workspaces TO authenticated;
GRANT SELECT ON TABLE public.workspace_members TO authenticated;
GRANT SELECT ON TABLE public.workspace_invitations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.projects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.project_files TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.project_messages TO authenticated;
GRANT SELECT ON TABLE public.project_access TO authenticated;
GRANT SELECT ON TABLE public.workspace_activity TO authenticated;
GRANT SELECT ON TABLE public.usage_events TO authenticated;
GRANT SELECT ON TABLE public.deployments TO authenticated;

GRANT SELECT (
  id, workspace_id, provider, label, account_label, status, scope_type,
  project_ids, scopes, hint, use_in_ai_builder, last_verified_at,
  last_error, expires_at, created_by, updated_at
) ON TABLE public.connected_services TO authenticated;

GRANT SELECT (
  id, workspace_id, name, kind, endpoint, auth_method, header_name,
  hint, tools, scopes, enabled, project_ids, status, last_verified_at,
  last_error, created_by, updated_at
) ON TABLE public.custom_connectors TO authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;

REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;
REVOKE EXECUTE ON FUNCTION private.is_workspace_member(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION private.has_workspace_role(text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_workspace_member(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.has_workspace_role(text, text[]) TO authenticated;

CREATE OR REPLACE FUNCTION private.bootstrap_workspace_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.owner_id IS NULL OR NEW.owner_id IS DISTINCT FROM (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Workspace owner must match the authenticated user'
      USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (NEW.id, NEW.owner_id, 'owner')
  ON CONFLICT (workspace_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.bootstrap_workspace_owner() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS workspaces_bootstrap_owner ON public.workspaces;
CREATE TRIGGER workspaces_bootstrap_owner
AFTER INSERT ON public.workspaces
FOR EACH ROW EXECUTE FUNCTION private.bootstrap_workspace_owner();

DROP POLICY IF EXISTS project_files_select_owner ON public.project_files;
DROP POLICY IF EXISTS project_files_insert_owner ON public.project_files;
DROP POLICY IF EXISTS project_files_update_owner ON public.project_files;
DROP POLICY IF EXISTS project_files_delete_owner ON public.project_files;

CREATE POLICY project_files_select_project_access
ON public.project_files FOR SELECT TO authenticated
USING (
  owner_id = (SELECT auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = project_files.project_id
      AND (p.owner_id = (SELECT auth.uid())
        OR (p.workspace_id IS NOT NULL AND private.is_workspace_member(p.workspace_id)))
  )
);

CREATE POLICY project_files_insert_project_editor
ON public.project_files FOR INSERT TO authenticated
WITH CHECK (
  owner_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = project_files.project_id
      AND (p.owner_id = (SELECT auth.uid())
        OR (p.workspace_id IS NOT NULL AND private.has_workspace_role(
          p.workspace_id, ARRAY['owner','admin','editor']::text[])))
  )
);

CREATE POLICY project_files_update_project_editor
ON public.project_files FOR UPDATE TO authenticated
USING (
  owner_id = (SELECT auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = project_files.project_id
      AND (p.owner_id = (SELECT auth.uid())
        OR (p.workspace_id IS NOT NULL AND private.has_workspace_role(
          p.workspace_id, ARRAY['owner','admin','editor']::text[])))
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = project_files.project_id
      AND (p.owner_id = (SELECT auth.uid())
        OR (p.workspace_id IS NOT NULL AND private.has_workspace_role(
          p.workspace_id, ARRAY['owner','admin','editor']::text[])))
  )
);

CREATE POLICY project_files_delete_project_editor
ON public.project_files FOR DELETE TO authenticated
USING (
  owner_id = (SELECT auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = project_files.project_id
      AND (p.owner_id = (SELECT auth.uid())
        OR (p.workspace_id IS NOT NULL AND private.has_workspace_role(
          p.workspace_id, ARRAY['owner','admin','editor']::text[])))
  )
);

DROP POLICY IF EXISTS project_messages_select_owner ON public.project_messages;
DROP POLICY IF EXISTS project_messages_insert_owner ON public.project_messages;
DROP POLICY IF EXISTS project_messages_update_owner ON public.project_messages;
DROP POLICY IF EXISTS project_messages_delete_owner ON public.project_messages;

CREATE POLICY project_messages_select_project_access
ON public.project_messages FOR SELECT TO authenticated
USING (
  owner_id = (SELECT auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = project_messages.project_id
      AND (p.owner_id = (SELECT auth.uid())
        OR (p.workspace_id IS NOT NULL AND private.is_workspace_member(p.workspace_id)))
  )
);

CREATE POLICY project_messages_insert_project_member
ON public.project_messages FOR INSERT TO authenticated
WITH CHECK (
  owner_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = project_messages.project_id
      AND (p.owner_id = (SELECT auth.uid())
        OR (p.workspace_id IS NOT NULL AND private.has_workspace_role(
          p.workspace_id, ARRAY['owner','admin','editor','viewer']::text[])))
  )
);

CREATE POLICY project_messages_update_own
ON public.project_messages FOR UPDATE TO authenticated
USING (owner_id = (SELECT auth.uid()))
WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY project_messages_delete_own
ON public.project_messages FOR DELETE TO authenticated
USING (owner_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION private.prevent_project_content_reassignment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id
     OR NEW.project_id IS DISTINCT FROM OLD.project_id THEN
    RAISE EXCEPTION 'Project content owner and project cannot be changed'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_project_content_reassignment() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS project_files_prevent_reassignment ON public.project_files;
CREATE TRIGGER project_files_prevent_reassignment
BEFORE UPDATE ON public.project_files
FOR EACH ROW EXECUTE FUNCTION private.prevent_project_content_reassignment();
DROP TRIGGER IF EXISTS project_messages_prevent_reassignment ON public.project_messages;
CREATE TRIGGER project_messages_prevent_reassignment
BEFORE UPDATE ON public.project_messages
FOR EACH ROW EXECUTE FUNCTION private.prevent_project_content_reassignment();
