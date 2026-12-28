-- Workspace-scoped credit accounts and append-only ledger.
-- Monetary amounts, plan allowances, operation rates, expiry policy, and spend priority
-- are intentionally not configured by this migration.

create table if not exists public.workspace_credit_accounts (
  workspace_id text primary key
    references public.workspaces(id) on delete restrict,
  balance bigint not null default 0
    check (balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null
    references public.workspaces(id) on delete restrict,
  actor_user_id uuid null
    references auth.users(id) on delete set null,
  entry_type text not null
    check (entry_type in (
      'subscription_grant',
      'credit_purchase',
      'promotional_grant',
      'usage_charge',
      'refund',
      'expiry',
      'manual_adjustment'
    )),
  amount bigint not null check (amount <> 0),
  balance_after bigint not null check (balance_after >= 0),
  idempotency_key text not null
    check (char_length(idempotency_key) between 8 and 200),
  description text not null default '',
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  constraint workspace_credit_ledger_entry_sign_check check (
    (entry_type in ('subscription_grant','credit_purchase','promotional_grant','refund') and amount > 0)
    or (entry_type in ('usage_charge','expiry') and amount < 0)
    or entry_type = 'manual_adjustment'
  ),
  constraint workspace_credit_ledger_workspace_idempotency_unique
    unique (workspace_id, idempotency_key)
);

create index if not exists workspace_credit_ledger_workspace_created_idx
  on public.workspace_credit_ledger (workspace_id, created_at desc);

create index if not exists workspace_credit_ledger_actor_created_idx
  on public.workspace_credit_ledger (actor_user_id, created_at desc)
  where actor_user_id is not null;

alter table public.workspace_credit_accounts enable row level security;
alter table public.workspace_credit_ledger enable row level security;

revoke all on table public.workspace_credit_accounts from public, anon, authenticated, service_role;
revoke all on table public.workspace_credit_ledger from public, anon, authenticated, service_role;

grant select on table public.workspace_credit_accounts to authenticated, service_role;
grant select on table public.workspace_credit_ledger to authenticated, service_role;

drop policy if exists workspace_credit_accounts_read_member_or_owner
  on public.workspace_credit_accounts;
create policy workspace_credit_accounts_read_member_or_owner
  on public.workspace_credit_accounts
  for select to authenticated
  using (
    (select private.is_workspace_member(workspace_id))
    or (select private.is_platform_owner())
  );

drop policy if exists workspace_credit_ledger_read_member_or_owner
  on public.workspace_credit_ledger;
create policy workspace_credit_ledger_read_member_or_owner
  on public.workspace_credit_ledger
  for select to authenticated
  using (
    (select private.is_workspace_member(workspace_id))
    or (select private.is_platform_owner())
  );

-- Ledger rows are immutable, including for service-role callers.
create or replace function private.prevent_workspace_credit_ledger_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'Workspace credit ledger is append-only'
    using errcode = '42501';
end;
$$;

revoke all on function private.prevent_workspace_credit_ledger_mutation()
  from public, anon, authenticated, service_role;

drop trigger if exists workspace_credit_ledger_append_only
  on public.workspace_credit_ledger;
create trigger workspace_credit_ledger_append_only
  before update or delete on public.workspace_credit_ledger
  for each row execute function private.prevent_workspace_credit_ledger_mutation();

-- A newly created workspace starts with a zero balance. No trial, grant, or price
-- is assumed here; the owner will configure credit policy separately.
create or replace function private.bootstrap_workspace_credit_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.workspace_credit_accounts (workspace_id)
  values (new.id)
  on conflict (workspace_id) do nothing;
  return new;
end;
$$;

revoke all on function private.bootstrap_workspace_credit_account()
  from public, anon, authenticated, service_role;

drop trigger if exists workspace_credit_account_bootstrap on public.workspaces;
create trigger workspace_credit_account_bootstrap
  after insert on public.workspaces
  for each row execute function private.bootstrap_workspace_credit_account();

insert into public.workspace_credit_accounts (workspace_id)
select w.id
from public.workspaces w
on conflict (workspace_id) do nothing;

-- All writes go through this atomic, idempotent server-side function.
-- Grant EXECUTE only to service_role; the application server must authenticate
-- the user, verify workspace membership/permissions, and validate operation costs
-- before invoking it with its server-side Supabase credential.
create or replace function public.apply_workspace_credit_transaction(
  p_workspace_id text,
  p_amount bigint,
  p_entry_type text,
  p_idempotency_key text,
  p_actor_user_id uuid default null,
  p_description text default '',
  p_metadata jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance bigint;
  v_existing public.workspace_credit_ledger%rowtype;
  v_ledger_id uuid;
  v_new_balance bigint;
begin
  if p_workspace_id is null or btrim(p_workspace_id) = '' then
    raise exception 'Workspace is required' using errcode = '22023';
  end if;

  if p_amount is null or p_amount = 0 then
    raise exception 'Credit transaction amount must be non-zero' using errcode = '22023';
  end if;

  if p_entry_type is null or p_entry_type not in (
    'subscription_grant','credit_purchase','promotional_grant',
    'usage_charge','refund','expiry','manual_adjustment'
  ) then
    raise exception 'Unsupported credit transaction type' using errcode = '22023';
  end if;

  if p_entry_type in ('subscription_grant','credit_purchase','promotional_grant','refund')
     and p_amount < 0 then
    raise exception 'This credit transaction type must add credits' using errcode = '22023';
  end if;

  if p_entry_type in ('usage_charge','expiry') and p_amount > 0 then
    raise exception 'This credit transaction type must deduct credits' using errcode = '22023';
  end if;

  if p_idempotency_key is null
     or char_length(p_idempotency_key) < 8
     or char_length(p_idempotency_key) > 200 then
    raise exception 'A valid idempotency key is required' using errcode = '22023';
  end if;

  if p_metadata is null or jsonb_typeof(p_metadata) <> 'object' then
    raise exception 'Transaction metadata must be a JSON object' using errcode = '22023';
  end if;

  insert into public.workspace_credit_accounts (workspace_id)
  values (p_workspace_id)
  on conflict (workspace_id) do nothing;

  select a.balance
    into v_balance
  from public.workspace_credit_accounts a
  where a.workspace_id = p_workspace_id
  for update;

  select l.*
    into v_existing
  from public.workspace_credit_ledger l
  where l.workspace_id = p_workspace_id
    and l.idempotency_key = p_idempotency_key;

  if found then
    if v_existing.amount <> p_amount
       or v_existing.entry_type <> p_entry_type
       or v_existing.actor_user_id is distinct from p_actor_user_id then
      raise exception 'Idempotency key was already used for a different credit transaction'
        using errcode = '23505';
    end if;

    return jsonb_build_object(
      'transaction_id', v_existing.id,
      'workspace_id', p_workspace_id,
      'amount', v_existing.amount,
      'entry_type', v_existing.entry_type,
      'balance', v_existing.balance_after,
      'idempotent_replay', true
    );
  end if;

  v_new_balance := v_balance + p_amount;
  if v_new_balance < 0 then
    raise exception 'Insufficient workspace credits'
      using errcode = 'P0001';
  end if;

  insert into public.workspace_credit_ledger (
    workspace_id, actor_user_id, entry_type, amount,
    balance_after, idempotency_key, description, metadata
  )
  values (
    p_workspace_id, p_actor_user_id, p_entry_type, p_amount,
    v_new_balance, p_idempotency_key, coalesce(p_description, ''), p_metadata
  )
  returning id into v_ledger_id;

  update public.workspace_credit_accounts
  set balance = v_new_balance,
      updated_at = now()
  where workspace_id = p_workspace_id;

  return jsonb_build_object(
    'transaction_id', v_ledger_id,
    'workspace_id', p_workspace_id,
    'amount', p_amount,
    'entry_type', p_entry_type,
    'balance', v_new_balance,
    'idempotent_replay', false
  );
end;
$$;

revoke all on function public.apply_workspace_credit_transaction(
  text,bigint,text,text,uuid,text,jsonb
) from public, anon, authenticated;
grant execute on function public.apply_workspace_credit_transaction(
  text,bigint,text,text,uuid,text,jsonb
) to service_role;
