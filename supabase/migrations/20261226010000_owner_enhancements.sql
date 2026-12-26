-- Incremental migration: Owner Control Centre enhancements
-- Adds per-user daily AI quota overrides, risk flags, owner notes, and global status announcements.

alter table if exists public.user_account_controls
  add column if not exists daily_ai_limit integer check (daily_ai_limit is null or (daily_ai_limit >= 1 and daily_ai_limit <= 100000)),
  add column if not exists risk_flag text not null default 'normal' check (risk_flag in ('normal', 'trusted', 'watch', 'restricted')),
  add column if not exists owner_notes text not null default '';

alter table if exists public.platform_settings
  add column if not exists announcement_enabled boolean not null default false,
  add column if not exists announcement_severity text not null default 'info' check (announcement_severity in ('info', 'warning', 'critical')),
  add column if not exists announcement_message text not null default '',
  add column if not exists announcement_target text not null default 'all' check (announcement_target in ('all', 'owners_only')),
  add column if not exists announcement_updated_by text,
  add column if not exists announcement_updated_at timestamptz;
