alter table public.project_messages
  add column if not exists mode text not null default 'plan'
    check (mode in ('plan', 'build')),
  add column if not exists file_paths text[] not null default '{}',
  add column if not exists error_message text;

create index if not exists project_messages_project_created_idx
  on public.project_messages (project_id, created_at);
