alter table public.projects
  add column if not exists pinned boolean not null default false,
  add column if not exists archived boolean not null default false,
  add column if not exists latest_screenshot_url text;
