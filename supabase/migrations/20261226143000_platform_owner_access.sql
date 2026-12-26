-- Platform owner allowlist and read-only owner visibility.
-- Authorization is derived from the signed Supabase JWT email claim, never user_metadata.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table if not exists private.platform_owner_allowlist (
  email text primary key,
  created_at timestamptz not null default now(),
  constraint platform_owner_allowlist_email_normalized
    check (email = lower(btrim(email)) and length(email) between 3 and 254)
);

alter table private.platform_owner_allowlist enable row level security;
revoke all on table private.platform_owner_allowlist from public, anon, authenticated;

insert into private.platform_owner_allowlist (email)
values
  ('dannyyoungofficial1@gmail.com'),
  ('dannyyoungofficail2@gmail.com')
on conflict (email) do nothing;

create or replace function private.is_platform_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.platform_owner_allowlist as owner_email
    where owner_email.email = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );
$$;

revoke all on function private.is_platform_owner() from public, anon;
grant execute on function private.is_platform_owner() to authenticated;

create policy "platform owners can read profiles"
  on public.profiles for select to authenticated
  using ((select private.is_platform_owner()));

create policy "platform owners can read workspaces"
  on public.workspaces for select to authenticated
  using ((select private.is_platform_owner()));

create policy "platform owners can read workspace members"
  on public.workspace_members for select to authenticated
  using ((select private.is_platform_owner()));

create policy "platform owners can read workspace invitations"
  on public.workspace_invitations for select to authenticated
  using ((select private.is_platform_owner()));

create policy "platform owners can read projects"
  on public.projects for select to authenticated
  using ((select private.is_platform_owner()));

create policy "platform owners can read project files"
  on public.project_files for select to authenticated
  using ((select private.is_platform_owner()));

create policy "platform owners can read project messages"
  on public.project_messages for select to authenticated
  using ((select private.is_platform_owner()));

create policy "platform owners can read project access"
  on public.project_access for select to authenticated
  using ((select private.is_platform_owner()));

create policy "platform owners can read workspace activity"
  on public.workspace_activity for select to authenticated
  using ((select private.is_platform_owner()));

create policy "platform owners can read connected services"
  on public.connected_services for select to authenticated
  using ((select private.is_platform_owner()));

create policy "platform owners can read custom connectors"
  on public.custom_connectors for select to authenticated
  using ((select private.is_platform_owner()));

create policy "platform owners can read usage events"
  on public.usage_events for select to authenticated
  using ((select private.is_platform_owner()));

create policy "platform owners can read deployments"
  on public.deployments for select to authenticated
  using ((select private.is_platform_owner()));
