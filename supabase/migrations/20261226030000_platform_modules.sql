-- AigoBuild Platform Modules Schema (Phase 4-7)
-- Idempotent migration adding design_systems, ai_tasks, project_checkpoints,
-- security_scans, and test_runs with strict RLS policies.

create table if not exists public.design_systems (
  id text primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  tokens jsonb not null default '{}'::jsonb,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_design_systems_workspace on public.design_systems(workspace_id);

alter table public.design_systems enable row level security;

drop policy if exists "design_systems_select_member" on public.design_systems;
create policy "design_systems_select_member"
  on public.design_systems for select
  using (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = design_systems.workspace_id
        and wm.user_id = auth.uid()
    )
  );

drop policy if exists "design_systems_write_member" on public.design_systems;
create policy "design_systems_write_member"
  on public.design_systems for all
  using (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = design_systems.workspace_id
        and wm.user_id = auth.uid()
        and wm.role in ('owner', 'admin', 'editor')
    )
  )
  with check (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = design_systems.workspace_id
        and wm.user_id = auth.uid()
        and wm.role in ('owner', 'admin', 'editor')
    )
  );

create table if not exists public.ai_tasks (
  id text primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  mode text not null default 'build' check (mode in ('plan', 'build', 'test', 'security', 'design')),
  status text not null default 'pending' check (status in ('pending', 'running', 'completed', 'failed', 'cancelled')),
  prompt text not null default '',
  logs jsonb not null default '[]'::jsonb,
  error_message text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_tasks_workspace_created on public.ai_tasks(workspace_id, created_at desc);
create index if not exists idx_ai_tasks_project on public.ai_tasks(project_id);

alter table public.ai_tasks enable row level security;

drop policy if exists "ai_tasks_select_member" on public.ai_tasks;
create policy "ai_tasks_select_member"
  on public.ai_tasks for select
  using (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = ai_tasks.workspace_id
        and wm.user_id = auth.uid()
    )
  );

drop policy if exists "ai_tasks_write_owner" on public.ai_tasks;
create policy "ai_tasks_write_owner"
  on public.ai_tasks for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create table if not exists public.project_checkpoints (
  id text primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  label text not null,
  files jsonb not null default '[]'::jsonb,
  file_count integer not null default 0,
  total_bytes integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_project_checkpoints_project on public.project_checkpoints(project_id, created_at desc);

alter table public.project_checkpoints enable row level security;

drop policy if exists "project_checkpoints_member_access" on public.project_checkpoints;
create policy "project_checkpoints_member_access"
  on public.project_checkpoints for all
  using (
    exists (
      select 1 from public.projects p
      join public.workspace_members wm on wm.workspace_id = p.workspace_id
      where p.id = project_checkpoints.project_id
        and wm.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.projects p
      join public.workspace_members wm on wm.workspace_id = p.workspace_id
      where p.id = project_checkpoints.project_id
        and wm.user_id = auth.uid()
        and wm.role in ('owner', 'admin', 'editor')
    )
  );

create table if not exists public.security_scans (
  id text primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  score integer not null check (score between 0 and 100),
  findings jsonb not null default '[]'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_security_scans_project on public.security_scans(project_id, created_at desc);

alter table public.security_scans enable row level security;

drop policy if exists "security_scans_member_access" on public.security_scans;
create policy "security_scans_member_access"
  on public.security_scans for all
  using (
    exists (
      select 1 from public.projects p
      join public.workspace_members wm on wm.workspace_id = p.workspace_id
      where p.id = security_scans.project_id
        and wm.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.projects p
      join public.workspace_members wm on wm.workspace_id = p.workspace_id
      where p.id = security_scans.project_id
        and wm.user_id = auth.uid()
    )
  );

create table if not exists public.test_runs (
  id text primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  passed integer not null default 0,
  failed integer not null default 0,
  warnings integer not null default 0,
  checks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_test_runs_project on public.test_runs(project_id, created_at desc);

alter table public.test_runs enable row level security;

drop policy if exists "test_runs_member_access" on public.test_runs;
create policy "test_runs_member_access"
  on public.test_runs for all
  using (
    exists (
      select 1 from public.projects p
      join public.workspace_members wm on wm.workspace_id = p.workspace_id
      where p.id = test_runs.project_id
        and wm.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.projects p
      join public.workspace_members wm on wm.workspace_id = p.workspace_id
      where p.id = test_runs.project_id
        and wm.user_id = auth.uid()
    )
  );
