-- Public owner predicate bridge required by billing RLS policies.
create or replace function public.is_platform_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $owner$
  select private.is_platform_owner();
$owner$;
revoke all on function public.is_platform_owner() from public;
grant execute on function public.is_platform_owner() to anon, authenticated, service_role;

-- AigoBuild — Complete SaaS Pricing, Billing & Subscription Management System
-- Version: 20261228000000
-- Target: Supabase PostgreSQL (auth.users + Row Level Security)
-- Depends on: 20261226000000_owner_control_centre.sql (public.is_platform_owner())

create extension if not exists pgcrypto;

-- Shared updated_at trigger helper
create or replace function public.billing_touch_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =========================================================================
-- 1. BILLING PLANS (Owner-controlled; zero hardcoded permanent prices)
-- =========================================================================
create table if not exists public.billing_plans (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null default '',
  sort_order integer not null default 0,
  is_free boolean not null default false,
  is_custom_pricing boolean not null default false,
  is_popular boolean not null default false,
  published boolean not null default false,
  archived boolean not null default false,
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  price_monthly_cents bigint check (price_monthly_cents is null or price_monthly_cents >= 0),
  price_annual_cents bigint check (price_annual_cents is null or price_annual_cents >= 0),
  custom_interval_label text,
  custom_interval_days integer check (custom_interval_days is null or custom_interval_days >= 1),
  custom_interval_price_cents bigint check (custom_interval_price_cents is null or custom_interval_price_cents >= 0),
  promo_price_monthly_cents bigint check (promo_price_monthly_cents is null or promo_price_monthly_cents >= 0),
  promo_price_annual_cents bigint check (promo_price_annual_cents is null or promo_price_annual_cents >= 0),
  promo_label text,
  promo_ends_at timestamptz,
  trial_days integer not null default 0 check (trial_days >= 0 and trial_days <= 365),
  allow_upgrade boolean not null default true,
  allow_downgrade boolean not null default true,
  upgrade_target_plan_ids uuid[] not null default '{}',
  downgrade_target_plan_ids uuid[] not null default '{}',
  allowed_models text[] not null default array['gemini-helium']::text[],
  cta_label text not null default 'Get started',
  badge_label text,
  status_rules jsonb not null default '{"gracePeriodDays": 7, "downgradeTiming": "period_end", "upgradeTiming": "immediate"}'::jsonb,
  created_by text not null default 'system',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_billing_plans_published on public.billing_plans (published, archived, sort_order);

drop trigger if exists trg_billing_plans_updated_at on public.billing_plans;
create trigger trg_billing_plans_updated_at
  before update on public.billing_plans
  for each row execute function public.billing_touch_updated_at();

-- =========================================================================
-- 2. PLAN FEATURES
-- =========================================================================
create table if not exists public.plan_features (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.billing_plans(id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 160),
  detail text not null default '',
  included boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_plan_features_plan_id on public.plan_features (plan_id, sort_order);

-- =========================================================================
-- 3. PLAN ENTITLEMENTS (Metered limits enforced server-side)
-- =========================================================================
create table if not exists public.plan_entitlements (
  plan_id uuid primary key references public.billing_plans(id) on delete cascade,
  monthly_ai_credits integer check (monthly_ai_credits is null or monthly_ai_credits >= 0),
  daily_ai_limit integer check (daily_ai_limit is null or daily_ai_limit >= 0),
  max_projects integer check (max_projects is null or max_projects >= 0),
  storage_limit_mb integer check (storage_limit_mb is null or storage_limit_mb >= 0),
  ai_generation_limit integer check (ai_generation_limit is null or ai_generation_limit >= 0),
  image_generation_limit integer check (image_generation_limit is null or image_generation_limit >= 0),
  max_team_members integer check (max_team_members is null or max_team_members >= 1),
  credits_per_build integer not null default 1 check (credits_per_build >= 0),
  credits_per_chat integer not null default 1 check (credits_per_chat >= 0),
  credits_per_image integer not null default 2 check (credits_per_image >= 0),
  credit_expiration_days integer check (credit_expiration_days is null or credit_expiration_days >= 1),
  reset_schedule text not null default 'monthly' check (reset_schedule in ('daily', 'monthly', 'billing_cycle', 'never')),
  priority_processing boolean not null default false,
  custom_integrations boolean not null default false,
  extra_limits jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_plan_entitlements_updated_at on public.plan_entitlements;
create trigger trg_plan_entitlements_updated_at
  before update on public.plan_entitlements
  for each row execute function public.billing_touch_updated_at();

-- =========================================================================
-- 4. BILLING CUSTOMERS
-- =========================================================================
create table if not exists public.billing_customers (
  id uuid primary key default gen_random_uuid(),
  user_id text not null unique,
  email text not null,
  display_name text not null default '',
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  preferred_currency text not null default 'USD' check (preferred_currency ~ '^[A-Z]{3}$'),
  stripe_customer_id text unique,
  paystack_customer_code text unique,
  tax_id text,
  billing_address jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_billing_customers_email on public.billing_customers (lower(email));

drop trigger if exists trg_billing_customers_updated_at on public.billing_customers;
create trigger trg_billing_customers_updated_at
  before update on public.billing_customers
  for each row execute function public.billing_touch_updated_at();

-- =========================================================================
-- 5. SUBSCRIPTIONS
-- =========================================================================
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.billing_customers(id) on delete cascade,
  user_id text not null,
  plan_id uuid not null references public.billing_plans(id) on delete restrict,
  provider text not null default 'free' check (provider in ('free', 'stripe', 'paystack', 'manual')),
  provider_subscription_id text,
  status text not null default 'incomplete' check (
    status in ('incomplete', 'trialing', 'active', 'past_due', 'grace_period', 'canceled', 'expired')
  ),
  billing_interval text not null default 'monthly' check (billing_interval in ('monthly', 'annual', 'custom', 'free')),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  unit_amount_cents bigint not null default 0 check (unit_amount_cents >= 0),
  discount_amount_cents bigint not null default 0 check (discount_amount_cents >= 0),
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null default (now() + interval '30 days'),
  trial_end timestamptz,
  grace_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  scheduled_plan_id uuid references public.billing_plans(id) on delete set null,
  scheduled_interval text check (scheduled_interval is null or scheduled_interval in ('monthly', 'annual', 'custom', 'free')),
  applied_coupon_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_subscriptions_user_id on public.subscriptions (user_id, created_at desc);
create index if not exists idx_subscriptions_status on public.subscriptions (status);
create index if not exists idx_subscriptions_plan_id on public.subscriptions (plan_id);
create unique index if not exists uq_subscriptions_provider_id
  on public.subscriptions (provider, provider_subscription_id)
  where provider_subscription_id is not null;

drop trigger if exists trg_subscriptions_updated_at on public.subscriptions;
create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.billing_touch_updated_at();

-- =========================================================================
-- 6. SUBSCRIPTION ITEMS
-- =========================================================================
create table if not exists public.subscription_items (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  plan_id uuid references public.billing_plans(id) on delete set null,
  item_type text not null default 'plan' check (item_type in ('plan', 'addon', 'credits')),
  description text not null,
  quantity integer not null default 1 check (quantity >= 1),
  unit_amount_cents bigint not null default 0 check (unit_amount_cents >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now()
);

create index if not exists idx_subscription_items_sub_id on public.subscription_items (subscription_id);

-- =========================================================================
-- 7. CREDIT PACKAGES (Extra metered packs configured by owner)
-- =========================================================================
create table if not exists public.credit_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null default '',
  credits integer not null check (credits >= 1),
  price_cents bigint not null check (price_cents >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  expiration_days integer check (expiration_days is null or expiration_days >= 1),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_credit_packages_updated_at on public.credit_packages;
create trigger trg_credit_packages_updated_at
  before update on public.credit_packages
  for each row execute function public.billing_touch_updated_at();

-- =========================================================================
-- 8. COUPONS & PROMOTIONS
-- =========================================================================
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(btrim(code)) and char_length(code) between 2 and 40),
  description text not null default '',
  discount_type text not null check (discount_type in ('percentage', 'fixed')),
  discount_value bigint not null check (discount_value > 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  duration text not null default 'once' check (duration in ('once', 'recurring')),
  duration_months integer check (duration_months is null or duration_months >= 1),
  max_redemptions integer check (max_redemptions is null or max_redemptions >= 1),
  redemptions_count integer not null default 0 check (redemptions_count >= 0),
  applicable_plan_ids uuid[] not null default '{}',
  active boolean not null default true,
  expires_at timestamptz,
  created_by text not null default 'system',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_coupons_updated_at on public.coupons;
create trigger trg_coupons_updated_at
  before update on public.coupons
  for each row execute function public.billing_touch_updated_at();

create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id) on delete cascade,
  user_id text not null,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  discount_amount_cents bigint not null default 0 check (discount_amount_cents >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  redeemed_at timestamptz not null default now()
);

create index if not exists idx_coupon_redemptions_coupon on public.coupon_redemptions (coupon_id);
create index if not exists idx_coupon_redemptions_user on public.coupon_redemptions (user_id);

-- =========================================================================
-- 9. PAYMENT TRANSACTIONS (Idempotent server-verified ledger)
-- =========================================================================
create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.billing_customers(id) on delete set null,
  user_id text not null,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  plan_id uuid references public.billing_plans(id) on delete set null,
  credit_package_id uuid references public.credit_packages(id) on delete set null,
  provider text not null check (provider in ('stripe', 'paystack', 'free', 'manual')),
  provider_reference text not null,
  idempotency_key text not null unique,
  kind text not null check (kind in ('subscription', 'renewal', 'upgrade', 'credits', 'refund')),
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'refunded', 'partially_refunded')),
  amount_cents bigint not null check (amount_cents >= 0),
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  tax_cents bigint not null default 0 check (tax_cents >= 0),
  refunded_cents bigint not null default 0 check (refunded_cents >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  verified_server_side boolean not null default false,
  failure_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payment_tx_user on public.payment_transactions (user_id, created_at desc);
create index if not exists idx_payment_tx_status on public.payment_transactions (status, created_at desc);
create index if not exists idx_payment_tx_provider on public.payment_transactions (provider, provider_reference);

drop trigger if exists trg_payment_tx_updated_at on public.payment_transactions;
create trigger trg_payment_tx_updated_at
  before update on public.payment_transactions
  for each row execute function public.billing_touch_updated_at();

-- =========================================================================
-- 10. INVOICES
-- =========================================================================
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  user_id text not null,
  customer_id uuid references public.billing_customers(id) on delete set null,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  transaction_id uuid references public.payment_transactions(id) on delete set null,
  status text not null default 'open' check (status in ('draft', 'open', 'paid', 'void', 'refunded')),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  subtotal_cents bigint not null default 0 check (subtotal_cents >= 0),
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  tax_cents bigint not null default 0 check (tax_cents >= 0),
  total_cents bigint not null default 0 check (total_cents >= 0),
  line_items jsonb not null default '[]'::jsonb,
  issued_at timestamptz not null default now(),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_invoices_user on public.invoices (user_id, issued_at desc);

-- =========================================================================
-- 11. PAYMENT METHODS (Tokenized display metadata ONLY — zero raw card data)
-- =========================================================================
create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  customer_id uuid references public.billing_customers(id) on delete cascade,
  provider text not null check (provider in ('stripe', 'paystack')),
  provider_payment_method_id text not null,
  brand text not null default 'Card',
  last4 text not null check (char_length(last4) = 4),
  exp_month integer check (exp_month is null or (exp_month between 1 and 12)),
  exp_year integer check (exp_year is null or exp_year >= 2024),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (provider, provider_payment_method_id)
);

create index if not exists idx_payment_methods_user on public.payment_methods (user_id);

-- =========================================================================
-- 12. USAGE BALANCES & USAGE TRANSACTIONS
-- =========================================================================
create table if not exists public.usage_balances (
  user_id text primary key,
  plan_id uuid references public.billing_plans(id) on delete set null,
  monthly_allowance integer,
  bonus_credits integer not null default 0 check (bonus_credits >= 0),
  credits_used_period integer not null default 0 check (credits_used_period >= 0),
  daily_requests_used integer not null default 0 check (daily_requests_used >= 0),
  daily_window_date date not null default current_date,
  image_generations_used integer not null default 0 check (image_generations_used >= 0),
  period_start timestamptz not null default now(),
  next_reset_at timestamptz not null default (now() + interval '30 days'),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_usage_balances_updated_at on public.usage_balances;
create trigger trg_usage_balances_updated_at
  before update on public.usage_balances
  for each row execute function public.billing_touch_updated_at();

create table if not exists public.usage_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  workspace_id text,
  project_id text,
  feature text not null check (feature in ('ai_build', 'ai_chat', 'image_gen', 'credit_grant', 'credit_purchase', 'plan_reset', 'refund_adjustment')),
  model text,
  credits_delta integer not null,
  balance_after integer not null,
  reference_id text,
  description text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_usage_tx_user on public.usage_transactions (user_id, created_at desc);

-- =========================================================================
-- 13. PAYMENT PROVIDER SETTINGS (PUBLIC metadata ONLY — secrets live in env!)
-- =========================================================================
create table if not exists public.payment_provider_settings (
  provider text primary key check (provider in ('stripe', 'paystack')),
  enabled boolean not null default false,
  mode text not null default 'test' check (mode in ('test', 'live')),
  public_key text not null default '',
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  supported_countries text[] not null default '{}',
  webhook_verified boolean not null default false,
  last_webhook_at timestamptz,
  updated_by text,
  updated_at timestamptz not null default now()
);

insert into public.payment_provider_settings (provider, enabled, mode, currency, supported_countries)
values
  ('stripe', false, 'test', 'USD', array['US', 'GB', 'EU', 'CA', 'AU']::text[]),
  ('paystack', false, 'test', 'NGN', array['NG', 'GH', 'ZA', 'KE']::text[])
on conflict (provider) do nothing;

-- =========================================================================
-- 14. BILLING EVENTS (Webhook idempotency + audit trail)
-- =========================================================================
create table if not exists public.billing_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_event_id text not null,
  event_type text not null,
  user_id text,
  processed boolean not null default false,
  payload jsonb not null default '{}'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  unique (provider, external_event_id)
);

create index if not exists idx_billing_events_created on public.billing_events (created_at desc);

-- =========================================================================
-- 15. BILLING SETTINGS (Singleton row id = 1)
-- =========================================================================
create table if not exists public.billing_settings (
  id integer primary key check (id = 1),
  default_currency text not null default 'USD' check (default_currency ~ '^[A-Z]{3}$'),
  supported_currencies text[] not null default array['USD', 'NGN', 'GBP', 'EUR']::text[],
  tax_enabled boolean not null default false,
  tax_label text not null default 'VAT',
  tax_rate_percent numeric(5,2) not null default 0 check (tax_rate_percent >= 0 and tax_rate_percent <= 100),
  billing_email text not null default '',
  invoice_prefix text not null default 'AIGO',
  next_invoice_seq integer not null default 1001,
  payment_retry_max integer not null default 3 check (payment_retry_max between 0 and 10),
  payment_retry_interval_hours integer not null default 24 check (payment_retry_interval_hours between 1 and 168),
  grace_period_days integer not null default 7 check (grace_period_days between 0 and 60),
  cancellation_policy text not null default 'period_end' check (cancellation_policy in ('immediate', 'period_end')),
  refund_policy text not null default 'Manual review by platform owner within 14 days of payment.',
  renewal_policy text not null default 'Auto-renewal requires explicit customer consent and verified recurring payment authorization.',
  credit_reset_policy text not null default 'monthly' check (credit_reset_policy in ('monthly', 'billing_cycle', 'daily')),
  notifications jsonb not null default '{
    "paymentSucceeded": true,
    "paymentFailed": true,
    "subscriptionActivated": true,
    "upcomingRenewal": true,
    "subscriptionCanceled": true,
    "creditLow": true,
    "planChanged": true,
    "invoiceAvailable": true
  }'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);

insert into public.billing_settings (id) values (1) on conflict (id) do nothing;

-- =========================================================================
-- 16. CUSTOMER BILLING NOTIFICATIONS
-- =========================================================================
create table if not exists public.billing_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  event_type text not null,
  title text not null,
  message text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_billing_notifications_user on public.billing_notifications (user_id, created_at desc);

-- =========================================================================
-- ROW LEVEL SECURITY (RLS) — Default deny across every billing table
-- =========================================================================
alter table public.billing_plans enable row level security;
alter table public.plan_features enable row level security;
alter table public.plan_entitlements enable row level security;
alter table public.billing_customers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.subscription_items enable row level security;
alter table public.credit_packages enable row level security;
alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.invoices enable row level security;
alter table public.payment_methods enable row level security;
alter table public.usage_balances enable row level security;
alter table public.usage_transactions enable row level security;
alter table public.payment_provider_settings enable row level security;
alter table public.billing_events enable row level security;
alter table public.billing_settings enable row level security;
alter table public.billing_notifications enable row level security;

-- Public catalog reads (published plans, features, entitlements, active credit packs)
drop policy if exists "plans_public_read_published" on public.billing_plans;
create policy "plans_public_read_published" on public.billing_plans
  for select to anon, authenticated
  using ((published = true and archived = false) or public.is_platform_owner());

drop policy if exists "plans_owner_write" on public.billing_plans;
create policy "plans_owner_write" on public.billing_plans
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "features_public_read" on public.plan_features;
create policy "features_public_read" on public.plan_features
  for select to anon, authenticated
  using (
    public.is_platform_owner() or exists (
      select 1 from public.billing_plans bp
      where bp.id = plan_id and bp.published = true and bp.archived = false
    )
  );

drop policy if exists "features_owner_write" on public.plan_features;
create policy "features_owner_write" on public.plan_features
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "entitlements_public_read" on public.plan_entitlements;
create policy "entitlements_public_read" on public.plan_entitlements
  for select to anon, authenticated
  using (
    public.is_platform_owner() or exists (
      select 1 from public.billing_plans bp
      where bp.id = plan_id and bp.published = true and bp.archived = false
    )
  );

drop policy if exists "entitlements_owner_write" on public.plan_entitlements;
create policy "entitlements_owner_write" on public.plan_entitlements
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "credit_packs_public_read" on public.credit_packages;
create policy "credit_packs_public_read" on public.credit_packages
  for select to anon, authenticated
  using (active = true or public.is_platform_owner());

drop policy if exists "credit_packs_owner_write" on public.credit_packages;
create policy "credit_packs_owner_write" on public.credit_packages
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

-- Customer read-only self access (NO client-side mutation of status, prices, or balances!)
drop policy if exists "billing_customers_self_read" on public.billing_customers;
create policy "billing_customers_self_read" on public.billing_customers
  for select to authenticated
  using (user_id = auth.uid()::text or public.is_platform_owner());

drop policy if exists "billing_customers_owner_write" on public.billing_customers;
create policy "billing_customers_owner_write" on public.billing_customers
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "subscriptions_self_read" on public.subscriptions;
create policy "subscriptions_self_read" on public.subscriptions
  for select to authenticated
  using (user_id = auth.uid()::text or public.is_platform_owner());

drop policy if exists "subscriptions_owner_write" on public.subscriptions;
create policy "subscriptions_owner_write" on public.subscriptions
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "sub_items_self_read" on public.subscription_items;
create policy "sub_items_self_read" on public.subscription_items
  for select to authenticated
  using (
    public.is_platform_owner() or exists (
      select 1 from public.subscriptions s where s.id = subscription_id and s.user_id = auth.uid()::text
    )
  );

drop policy if exists "sub_items_owner_write" on public.subscription_items;
create policy "sub_items_owner_write" on public.subscription_items
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "payment_tx_self_read" on public.payment_transactions;
create policy "payment_tx_self_read" on public.payment_transactions
  for select to authenticated
  using (user_id = auth.uid()::text or public.is_platform_owner());

drop policy if exists "payment_tx_owner_write" on public.payment_transactions;
create policy "payment_tx_owner_write" on public.payment_transactions
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "invoices_self_read" on public.invoices;
create policy "invoices_self_read" on public.invoices
  for select to authenticated
  using (user_id = auth.uid()::text or public.is_platform_owner());

drop policy if exists "invoices_owner_write" on public.invoices;
create policy "invoices_owner_write" on public.invoices
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "payment_methods_self_read" on public.payment_methods;
create policy "payment_methods_self_read" on public.payment_methods
  for select to authenticated
  using (user_id = auth.uid()::text or public.is_platform_owner());

drop policy if exists "payment_methods_owner_write" on public.payment_methods;
create policy "payment_methods_owner_write" on public.payment_methods
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "usage_balances_self_read" on public.usage_balances;
create policy "usage_balances_self_read" on public.usage_balances
  for select to authenticated
  using (user_id = auth.uid()::text or public.is_platform_owner());

drop policy if exists "usage_balances_owner_write" on public.usage_balances;
create policy "usage_balances_owner_write" on public.usage_balances
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "usage_tx_self_read" on public.usage_transactions;
create policy "usage_tx_self_read" on public.usage_transactions
  for select to authenticated
  using (user_id = auth.uid()::text or public.is_platform_owner());

drop policy if exists "usage_tx_owner_write" on public.usage_transactions;
create policy "usage_tx_owner_write" on public.usage_transactions
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "coupon_redemptions_self_read" on public.coupon_redemptions;
create policy "coupon_redemptions_self_read" on public.coupon_redemptions
  for select to authenticated
  using (user_id = auth.uid()::text or public.is_platform_owner());

drop policy if exists "coupon_redemptions_owner_write" on public.coupon_redemptions;
create policy "coupon_redemptions_owner_write" on public.coupon_redemptions
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "billing_notifications_self_read" on public.billing_notifications;
create policy "billing_notifications_self_read" on public.billing_notifications
  for select to authenticated
  using (user_id = auth.uid()::text or public.is_platform_owner());

drop policy if exists "billing_notifications_self_mark_read" on public.billing_notifications;
create policy "billing_notifications_self_mark_read" on public.billing_notifications
  for update to authenticated
  using (user_id = auth.uid()::text)
  with check (user_id = auth.uid()::text);

-- Owner-only administration tables
drop policy if exists "coupons_owner_all" on public.coupons;
create policy "coupons_owner_all" on public.coupons
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "provider_settings_owner_all" on public.payment_provider_settings;
create policy "provider_settings_owner_all" on public.payment_provider_settings
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "billing_events_owner_all" on public.billing_events;
create policy "billing_events_owner_all" on public.billing_events
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

drop policy if exists "billing_settings_owner_all" on public.billing_settings;
create policy "billing_settings_owner_all" on public.billing_settings
  for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

-- Paid checkout remains disabled until provider secrets and webhook verification are complete.
alter table public.billing_plans
  add column if not exists checkout_enabled boolean not null default false;
