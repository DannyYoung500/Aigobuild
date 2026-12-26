-- AigoBuild Core Application Schema for Supabase (PostgreSQL + RLS + Storage + Realtime)
-- Safe to run idempotently on the existing AigoBuild Supabase project.
-- Complements 20261226000000_owner_control_centre.sql and 20261226010000_owner_enhancements.sql.

-- 1. User Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null default 'Builder',
  avatar_url text,
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  default_mode text not null default 'plan' check (default_mode in ('plan', 'build')),
  default_reasoning text not null default 'medium' check (default_reasoning in ('low', 'medium', 'high')),
  auto_preview boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- 2. Workspaces (for team/project isolation)
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.workspaces enable row level security;

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'editor' check (role in ('owner', 'admin', 'editor', 'viewer')),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

alter table public.workspace_members enable row level security;

create or replace function public.is_workspace_member(ws_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = ws_id and wm.user_id = auth.uid()
  ) or exists (
    select 1 from public.workspaces w
    where w.id = ws_id and w.owner_id = auth.uid()
  );
$$;

drop policy if exists "workspaces_select_member" on public.workspaces;
create policy "workspaces_select_member" on public.workspaces
  for select using (public.is_workspace_member(id));

drop policy if exists "workspaces_insert_owner" on public.workspaces;
create policy "workspaces_insert_owner" on public.workspaces
  for insert with check (owner_id = auth.uid());

drop policy if exists "workspaces_update_owner" on public.workspaces;
create policy "workspaces_update_owner" on public.workspaces
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "workspaces_delete_owner" on public.workspaces;
create policy "workspaces_delete_owner" on public.workspaces
  for delete using (owner_id = auth.uid());

drop policy if exists "workspace_members_select" on public.workspace_members;
create policy "workspace_members_select" on public.workspace_members
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists "workspace_members_manage_owner" on public.workspace_members;
create policy "workspace_members_manage_owner" on public.workspace_members
  for all using (
    exists (
      select 1 from public.workspaces w
      where w.id = workspace_id and w.owner_id = auth.uid()
    )
  ) with check (
    exists (
      select 1 from public.workspaces w
      where w.id = workspace_id and w.owner_id = auth.uid()
    )
  );

-- 3. Projects
create table if not exists public.projects (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete set null,
  name text not null,
  description text not null default '',
  template_id text,
  icon_url text,
  latest_screenshot_url text,
  project_type text,
  mode text not null default 'plan' check (mode in ('plan', 'build')),
  entry_file text not null default 'index.html',
  file_count integer not null default 0 check (file_count >= 0),
  status text not null default 'draft' check (status in ('draft', 'ready', 'error')),
  pinned boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_owner_updated on public.projects(owner_id, updated_at desc);
create index if not exists idx_projects_workspace_updated on public.projects(workspace_id, updated_at desc);

alter table public.projects enable row level security;

create or replace function public.can_access_project(p_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.projects p
    where p.id = p_id
      and (
        p.owner_id = auth.uid()
        or (p.workspace_id is not null and public.is_workspace_member(p.workspace_id))
      )
  );
$$;

drop policy if exists "projects_select_access" on public.projects;
create policy "projects_select_access" on public.projects
  for select using (
    owner_id = auth.uid()
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  );

drop policy if exists "projects_insert_own" on public.projects;
create policy "projects_insert_own" on public.projects
  for insert with check (owner_id = auth.uid());

drop policy if exists "projects_update_access" on public.projects;
create policy "projects_update_access" on public.projects
  for update using (
    owner_id = auth.uid()
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  ) with check (
    owner_id = auth.uid()
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  );

drop policy if exists "projects_delete_own" on public.projects;
create policy "projects_delete_own" on public.projects
  for delete using (owner_id = auth.uid());

-- 4. Project Files
create table if not exists public.project_files (
  id text not null,
  project_id text not null references public.projects(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  path text not null,
  language text not null default 'plaintext',
  content text not null default '',
  updated_at timestamptz not null default now(),
  primary key (project_id, id)
);

create index if not exists idx_project_files_project on public.project_files(project_id);

alter table public.project_files enable row level security;

drop policy if exists "project_files_select" on public.project_files;
create policy "project_files_select" on public.project_files
  for select using (public.can_access_project(project_id));

drop policy if exists "project_files_write" on public.project_files;
create policy "project_files_write" on public.project_files
  for all using (public.can_access_project(project_id))
  with check (public.can_access_project(project_id) and owner_id = auth.uid());

-- 5. Conversations & Messages
create table if not exists public.project_conversations (
  id text primary key,
  project_id text not null references public.projects(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Main conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_project_conversations_project on public.project_conversations(project_id, updated_at desc);

alter table public.project_conversations enable row level security;

drop policy if exists "conversations_all_access" on public.project_conversations;
create policy "conversations_all_access" on public.project_conversations
  for all using (public.can_access_project(project_id))
  with check (public.can_access_project(project_id) and owner_id = auth.uid());

create table if not exists public.project_messages (
  id text primary key,
  project_id text not null references public.projects(id) on delete cascade,
  conversation_id text references public.project_conversations(id) on delete set null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  mode text not null check (mode in ('plan', 'build')),
  content text not null,
  file_paths jsonb not null default '[]'::jsonb,
  screenshots jsonb not null default '[]'::jsonb,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists idx_project_messages_project_created on public.project_messages(project_id, created_at asc);

alter table public.project_messages enable row level security;

drop policy if exists "messages_all_access" on public.project_messages;
create policy "messages_all_access" on public.project_messages
  for all using (public.can_access_project(project_id))
  with check (public.can_access_project(project_id) and owner_id = auth.uid());

-- 6. Project Screenshots (linked to Storage bucket `project-screenshots`)
create table if not exists public.project_screenshots (
  id text primary key,
  project_id text not null references public.projects(id) on delete cascade,
  conversation_id text references public.project_conversations(id) on delete set null,
  message_id text references public.project_messages(id) on delete set null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null,
  public_url text,
  label text not null default 'Preview capture',
  viewport text not null default 'desktop' check (viewport in ('desktop', 'tablet', 'mobile')),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  mime_type text not null default 'image/png',
  size_bytes integer not null default 0 check (size_bytes >= 0),
  annotated boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_project_screenshots_project_created on public.project_screenshots(project_id, created_at desc);

alter table public.project_screenshots enable row level security;

drop policy if exists "screenshots_select" on public.project_screenshots;
create policy "screenshots_select" on public.project_screenshots
  for select using (public.can_access_project(project_id));

drop policy if exists "screenshots_insert" on public.project_screenshots;
create policy "screenshots_insert" on public.project_screenshots
  for insert with check (public.can_access_project(project_id) and owner_id = auth.uid());

drop policy if exists "screenshots_delete" on public.project_screenshots;
create policy "screenshots_delete" on public.project_screenshots
  for delete using (owner_id = auth.uid());

-- 7. User Settings
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  sidebar_collapsed boolean not null default false,
  auto_screenshot boolean not null default true,
  default_ai_provider text not null default 'gemini' check (default_ai_provider in ('gemini', 'openai', 'anthropic')),
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

drop policy if exists "user_settings_own" on public.user_settings;
create policy "user_settings_own" on public.user_settings
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 8. Private Storage Bucket for Screenshots (`project-screenshots`)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'project-screenshots',
  'project-screenshots',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists "screenshots_bucket_select_own" on storage.objects;
create policy "screenshots_bucket_select_own" on storage.objects
  for select using (
    bucket_id = 'project-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "screenshots_bucket_insert_own" on storage.objects;
create policy "screenshots_bucket_insert_own" on storage.objects
  for insert with check (
    bucket_id = 'project-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "screenshots_bucket_delete_own" on storage.objects;
create policy "screenshots_bucket_delete_own" on storage.objects
  for delete using (
    bucket_id = 'project-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 9. Updated-at trigger helper
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_projects_updated on public.projects;
create trigger trg_projects_updated before update on public.projects
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_project_conversations_updated on public.project_conversations;
create trigger trg_project_conversations_updated before update on public.project_conversations
  for each row execute function public.touch_updated_at();

-- 10. Realtime subscriptions (non-fatal if already present)
do $$
begin
  alter publication supabase_realtime add table public.projects;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.project_messages;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.project_screenshots;
exception when duplicate_object then null;
end $$;
