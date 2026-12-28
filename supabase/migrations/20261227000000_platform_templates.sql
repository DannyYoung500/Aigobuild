-- AigoBuild Platform Templates Schema
-- Strictly separates owner-published Gallery templates from private user projects.
-- Apply after 20261226000000_owner_control_centre.sql.

create table if not exists public.platform_templates (
  id text primary key,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  category text not null check (
    category in (
      'Business Websites',
      'SaaS',
      'Dashboards',
      'Commerce',
      'Marketing',
      'Blogs',
      'Admin Panels',
      'Telegram Mini Apps',
      'Social Platforms',
      'Developer Tools',
      'Portfolios'
    )
  ),
  stack text not null default 'HTML / CSS / JS' check (char_length(btrim(stack)) between 1 and 60),
  description text not null default '' check (char_length(description) <= 600),
  prompt_hint text not null default '' check (char_length(prompt_hint) <= 400),
  image_url text check (
    image_url is null
    or image_url ~* '^https?://'
    or image_url ~* '^data:image/(png|jpeg|webp);base64,'
  ),
  schematic text not null default 'grid' check (
    schematic in ('grid', 'split', 'columns', 'editorial', 'console', 'catalog')
  ),
  files jsonb not null default '[]'::jsonb check (jsonb_typeof(files) = 'array'),
  published boolean not null default false,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_platform_templates_published
  on public.platform_templates (published, updated_at desc);

create index if not exists idx_platform_templates_category
  on public.platform_templates (category)
  where published = true;

alter table public.platform_templates enable row level security;

-- Public Gallery read: ONLY published templates are visible to regular users or guests.
drop policy if exists "Public can view published platform templates" on public.platform_templates;
create policy "Public can view published platform templates"
  on public.platform_templates
  for select
  to anon, authenticated
  using (published = true);

-- Owner management: only verified platform owners can view drafts and mutate templates.
drop policy if exists "Platform owners can manage all platform templates" on public.platform_templates;
create policy "Platform owners can manage all platform templates"
  on public.platform_templates
  for all
  to authenticated
  using (public.is_platform_owner())
  with check (public.is_platform_owner());

grant select on public.platform_templates to anon, authenticated;
grant insert, update, delete on public.platform_templates to authenticated;
grant all on public.platform_templates to service_role;
