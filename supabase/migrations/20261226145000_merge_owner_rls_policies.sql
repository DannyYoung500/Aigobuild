-- Fold platform-owner visibility into existing SELECT policies to avoid
-- duplicate permissive policies while preserving each table's current access rules.

alter policy profiles_select_own on public.profiles
  using ((id = (select auth.uid())) or (select private.is_platform_owner()));

alter policy workspaces_select_member on public.workspaces
  using ((select private.is_workspace_member(id)) or (select private.is_platform_owner()));

alter policy workspace_members_select_member on public.workspace_members
  using ((select private.is_workspace_member(workspace_id)) or (select private.is_platform_owner()));

alter policy workspace_invitations_select_member on public.workspace_invitations
  using (
    (select private.is_workspace_member(workspace_id))
    or (lower(email) = lower((select auth.jwt() ->> 'email')))
    or (select private.is_platform_owner())
  );

alter policy projects_select_owner_or_workspace_member on public.projects
  using (
    (owner_id = (select auth.uid()))
    or ((workspace_id is not null) and (select private.is_workspace_member(workspace_id)))
    or (select private.is_platform_owner())
  );

alter policy project_files_select_project_access on public.project_files
  using (
    (owner_id = (select auth.uid()))
    or exists (
      select 1 from public.projects p
      where p.id = project_files.project_id
        and (
          p.owner_id = (select auth.uid())
          or ((p.workspace_id is not null) and (select private.is_workspace_member(p.workspace_id)))
        )
    )
    or (select private.is_platform_owner())
  );

alter policy project_messages_select_project_access on public.project_messages
  using (
    (owner_id = (select auth.uid()))
    or exists (
      select 1 from public.projects p
      where p.id = project_messages.project_id
        and (
          p.owner_id = (select auth.uid())
          or ((p.workspace_id is not null) and (select private.is_workspace_member(p.workspace_id)))
        )
    )
    or (select private.is_platform_owner())
  );

alter policy project_access_select_member on public.project_access
  using ((select private.is_workspace_member(workspace_id)) or (select private.is_platform_owner()));

alter policy workspace_activity_select_member on public.workspace_activity
  using ((select private.is_workspace_member(workspace_id)) or (select private.is_platform_owner()));

alter policy connected_services_select_admin on public.connected_services
  using (
    (select private.has_workspace_role(workspace_id, array['owner','admin']::text[]))
    or (select private.is_platform_owner())
  );

alter policy custom_connectors_select_admin on public.custom_connectors
  using (
    (select private.has_workspace_role(workspace_id, array['owner','admin']::text[]))
    or (select private.is_platform_owner())
  );

alter policy usage_events_select_owner on public.usage_events
  using ((owner_id = (select auth.uid())) or (select private.is_platform_owner()));

alter policy deployments_select_member on public.deployments
  using ((select private.is_workspace_member(workspace_id)) or (select private.is_platform_owner()));

drop policy if exists "platform owners can read profiles" on public.profiles;
drop policy if exists "platform owners can read workspaces" on public.workspaces;
drop policy if exists "platform owners can read workspace members" on public.workspace_members;
drop policy if exists "platform owners can read workspace invitations" on public.workspace_invitations;
drop policy if exists "platform owners can read projects" on public.projects;
drop policy if exists "platform owners can read project files" on public.project_files;
drop policy if exists "platform owners can read project messages" on public.project_messages;
drop policy if exists "platform owners can read project access" on public.project_access;
drop policy if exists "platform owners can read workspace activity" on public.workspace_activity;
drop policy if exists "platform owners can read connected services" on public.connected_services;
drop policy if exists "platform owners can read custom connectors" on public.custom_connectors;
drop policy if exists "platform owners can read usage events" on public.usage_events;
drop policy if exists "platform owners can read deployments" on public.deployments;
