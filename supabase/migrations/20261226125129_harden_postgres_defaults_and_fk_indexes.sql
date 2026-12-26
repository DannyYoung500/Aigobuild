-- Harden objects created by the postgres migration owner.
-- Applied to Supabase project yxsqkngzsuoqxirhgnqg on 2026-12-26.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- Add indexes for foreign keys flagged by Supabase Performance Advisor.
CREATE INDEX IF NOT EXISTS connected_services_created_by_idx
  ON public.connected_services (created_by);
CREATE INDEX IF NOT EXISTS custom_connectors_created_by_idx
  ON public.custom_connectors (created_by);
CREATE INDEX IF NOT EXISTS custom_connectors_workspace_id_idx
  ON public.custom_connectors (workspace_id);
CREATE INDEX IF NOT EXISTS deployments_created_by_idx
  ON public.deployments (created_by);
CREATE INDEX IF NOT EXISTS deployments_workspace_id_idx
  ON public.deployments (workspace_id);
CREATE INDEX IF NOT EXISTS project_access_project_id_idx
  ON public.project_access (project_id);
CREATE INDEX IF NOT EXISTS project_messages_owner_id_idx
  ON public.project_messages (owner_id);
CREATE INDEX IF NOT EXISTS usage_events_workspace_id_idx
  ON public.usage_events (workspace_id);
CREATE INDEX IF NOT EXISTS workspace_activity_actor_id_idx
  ON public.workspace_activity (actor_id);
CREATE INDEX IF NOT EXISTS workspace_invitations_invited_by_idx
  ON public.workspace_invitations (invited_by);
CREATE INDEX IF NOT EXISTS workspace_invitations_workspace_id_idx
  ON public.workspace_invitations (workspace_id);
CREATE INDEX IF NOT EXISTS workspace_members_user_id_idx
  ON public.workspace_members (user_id);
CREATE INDEX IF NOT EXISTS workspaces_owner_id_idx
  ON public.workspaces (owner_id);

-- Avoid overlapping SELECT policies: members can read; admins can mutate.
DROP POLICY IF EXISTS project_access_manage_admin ON public.project_access;
CREATE POLICY project_access_insert_admin
  ON public.project_access FOR INSERT TO authenticated
  WITH CHECK (private.has_workspace_role(workspace_id, ARRAY['owner','admin']::text[]));
CREATE POLICY project_access_update_admin
  ON public.project_access FOR UPDATE TO authenticated
  USING (private.has_workspace_role(workspace_id, ARRAY['owner','admin']::text[]))
  WITH CHECK (private.has_workspace_role(workspace_id, ARRAY['owner','admin']::text[]));
CREATE POLICY project_access_delete_admin
  ON public.project_access FOR DELETE TO authenticated
  USING (private.has_workspace_role(workspace_id, ARRAY['owner','admin']::text[]));
