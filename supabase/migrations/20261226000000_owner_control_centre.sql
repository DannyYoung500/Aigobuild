-- AigoBuild Private Owner Control Centre Migration
-- Version: 20261226000000
-- Target: Supabase PostgreSQL (auth.users + Row Level Security)
-- IMPORTANT: Both authorized owner emails are preserved verbatim as supplied.

create extension if not exists pgcrypto;

-- 1. Protected platform owner allowlist
create table if not exists public.platform_owners (
  email text primary key check (email = lower(btrim(email)) and position('@' in email) > 1),
  is_immutable boolean not null default false,
  granted_by text not null default 'system_migration',
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- Seed the exact two authorized platform owners (immutable primary accounts)
insert into public.platform_owners (email, is_immutable, granted_by, notes)
values
  ('dannyyoungofficial1@gmail.com', true, 'system_migration', 'Primary platform owner'),
  ('dannyyoungofficail2@gmail.com', true, 'system_migration', 'Primary platform owner')
on conflict (email) do update
  set is_immutable = true;

-- Prevent accidental or malicious removal of immutable primary owners
create or replace function public.prevent_immutable_owner_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_immutable then
    raise exception 'Primary platform owner accounts are immutable and cannot be modified or deleted.';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_immutable_owners on public.platform_owners;
create trigger trg_protect_immutable_owners
  before update or delete on public.platform_owners
  for each row execute function public.prevent_immutable_owner_mutation();

-- 2. Secure authorization function used by RLS policies & server RPCs
create or replace function public.is_platform_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_owners po
    where po.email = lower(btrim(coalesce(auth.jwt() ->> 'email', '')))
      and coalesce((auth.jwt() ->> 'email_verified')::boolean, false) = true
  );
$$;

revoke all on function public.is_platform_owner() from public;
grant execute on function public.is_platform_owner() to authenticated, service_role;

-- 3. User account suspension / deletion controls
create table if not exists public.user_account_controls (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  status text not null default 'active' check (status in ('active', 'suspended', 'deleted')),
  reason text not null default '',
  updated_by text not null,
  updated_at timestamptz not null default now()
);

-- 4. Append-only owner audit log
create table if not exists public.owner_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_uid uuid references auth.users(id) on delete set null,
  actor_email text not null,
  action text not null,
  resource_type text not null check (
    resource_type in ('user', 'workspace', 'project', 'setting', 'security', 'owner_access', 'billing', 'integration')
  ),
  resource_id text not null,
  details jsonb not null default '{}'::jsonb,
  outcome text not null default 'success' check (outcome in ('success', 'denied', 'error')),
  created_at timestamptz not null default now()
);

create index if not exists idx_owner_audit_logs_created_at on public.owner_audit_logs (created_at desc);
create index if not exists idx_owner_audit_logs_actor_email on public.owner_audit_logs (actor_email);

-- 5. Security events log
create table if not exists public.security_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  severity text not null check (severity in ('info', 'warning', 'critical')),
  actor_uid uuid references auth.users(id) on delete set null,
  actor_email text not null,
  message text not null,
  route text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_security_events_created_at on public.security_events (created_at desc);
create index if not exists idx_security_events_severity on public.security_events (severity);

-- 6. Platform settings & feature flags (singleton row id = 1)
create table if not exists public.platform_settings (
  id integer primary key check (id = 1),
  maintenance_mode boolean not null default false,
  maintenance_message text not null default 'AigoBuild is currently undergoing scheduled maintenance. Please check back shortly.',
  allow_new_signups boolean not null default true,
  features jsonb not null default '{
    "aiBuild": true,
    "mcpTools": true,
    "githubSync": true,
    "vercelDeploy": true,
    "customConnectors": true,
    "templateGallery": true
  }'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (id)
values (1)
on conflict (id) do nothing;

-- =========================================================================
-- ROW LEVEL SECURITY (RLS) — Default deny; owners verified by DB function
-- =========================================================================
alter table public.platform_owners enable row level security;
alter table public.user_account_controls enable row level security;
alter table public.owner_audit_logs enable row level security;
alter table public.security_events enable row level security;
alter table public.platform_settings enable row level security;

-- platform_owners: only verified platform owners can read; no self-elevation
drop policy if exists "platform_owners_select_owner" on public.platform_owners;
create policy "platform_owners_select_owner"
  on public.platform_owners for select
  to authenticated
  using (public.is_platform_owner());

drop policy if exists "platform_owners_write_owner" on public.platform_owners;
create policy "platform_owners_write_owner"
  on public.platform_owners for insert
  to authenticated
  with check (public.is_platform_owner() and is_immutable = false);

drop policy if exists "platform_owners_delete_owner" on public.platform_owners;
create policy "platform_owners_delete_owner"
  on public.platform_owners for delete
  to authenticated
  using (public.is_platform_owner() and is_immutable = false);

-- user_account_controls: owners manage all; users can never alter their own status
drop policy if exists "user_controls_owner_all" on public.user_account_controls;
create policy "user_controls_owner_all"
  on public.user_account_controls for all
  to authenticated
  using (public.is_platform_owner())
  with check (public.is_platform_owner());

-- owner_audit_logs: append-only (select + insert by owner; NO update/delete)
drop policy if exists "owner_audit_select_owner" on public.owner_audit_logs;
create policy "owner_audit_select_owner"
  on public.owner_audit_logs for select
  to authenticated
  using (public.is_platform_owner());

drop policy if exists "owner_audit_insert_owner" on public.owner_audit_logs;
create policy "owner_audit_insert_owner"
  on public.owner_audit_logs for insert
  to authenticated
  with check (public.is_platform_owner());

-- security_events: owners read; server service_role writes denied attempts
drop policy if exists "security_events_select_owner" on public.security_events;
create policy "security_events_select_owner"
  on public.security_events for select
  to authenticated
  using (public.is_platform_owner());

drop policy if exists "security_events_insert_owner" on public.security_events;
create policy "security_events_insert_owner"
  on public.security_events for insert
  to authenticated
  with check (public.is_platform_owner());

-- platform_settings: readable for maintenance flag; writable ONLY by owners
drop policy if exists "platform_settings_read_all" on public.platform_settings;
create policy "platform_settings_read_all"
  on public.platform_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "platform_settings_update_owner" on public.platform_settings;
create policy "platform_settings_update_owner"
  on public.platform_settings for update
  to authenticated
  using (public.is_platform_owner())
  with check (public.is_platform_owner());
