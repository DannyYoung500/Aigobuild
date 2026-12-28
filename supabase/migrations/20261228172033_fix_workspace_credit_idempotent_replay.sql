-- Return the current workspace balance on retry.
-- The original ledger row retains its historical balance_after.

create or replace function public.apply_workspace_credit_transaction(
  p_workspace_id text,
  p_amount bigint,
  p_entry_type text,
  p_idempotency_key text,
  p_actor_user_id uuid default null,
  p_description text default '',
  p_metadata jsonb default '{}'::jsonb
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_balance bigint;
  v_existing public.workspace_credit_ledger%rowtype;
  v_ledger_id uuid;
  v_new_balance bigint;
begin
  if p_workspace_id is null or btrim(p_workspace_id) = '' then raise exception 'Workspace is required' using errcode = '22023'; end if;
  if p_amount is null or p_amount = 0 then raise exception 'Credit transaction amount must be non-zero' using errcode = '22023'; end if;
  if p_entry_type is null or p_entry_type not in (
    'subscription_grant','credit_purchase','promotional_grant','usage_charge','refund','expiry','manual_adjustment'
  ) then raise exception 'Unsupported credit transaction type' using errcode = '22023'; end if;
  if p_entry_type in ('subscription_grant','credit_purchase','promotional_grant','refund') and p_amount < 0 then
    raise exception 'This credit transaction type must add credits' using errcode = '22023';
  end if;
  if p_entry_type in ('usage_charge','expiry') and p_amount > 0 then
    raise exception 'This credit transaction type must deduct credits' using errcode = '22023';
  end if;
  if p_idempotency_key is null or char_length(p_idempotency_key) < 8 or char_length(p_idempotency_key) > 200 then
    raise exception 'A valid idempotency key is required' using errcode = '22023';
  end if;
  if p_metadata is null or jsonb_typeof(p_metadata) <> 'object' then
    raise exception 'Transaction metadata must be a JSON object' using errcode = '22023';
  end if;

  insert into public.workspace_credit_accounts (workspace_id)
  values (p_workspace_id) on conflict (workspace_id) do nothing;

  select a.balance into v_balance
  from public.workspace_credit_accounts a
  where a.workspace_id = p_workspace_id
  for update;

  select l.* into v_existing
  from public.workspace_credit_ledger l
  where l.workspace_id = p_workspace_id and l.idempotency_key = p_idempotency_key;

  if found then
    if v_existing.amount <> p_amount
       or v_existing.entry_type <> p_entry_type
       or v_existing.actor_user_id is distinct from p_actor_user_id
       or v_existing.description <> coalesce(p_description,'')
       or v_existing.metadata <> p_metadata then
      raise exception 'Idempotency key was already used for a different credit transaction' using errcode = '23505';
    end if;
    return jsonb_build_object(
      'transaction_id',v_existing.id,'workspace_id',p_workspace_id,
      'amount',v_existing.amount,'entry_type',v_existing.entry_type,
      'balance',v_balance,'idempotent_replay',true
    );
  end if;

  v_new_balance := v_balance + p_amount;
  if v_new_balance < 0 then raise exception 'Insufficient workspace credits' using errcode = 'P0001'; end if;

  insert into public.workspace_credit_ledger (
    workspace_id,actor_user_id,entry_type,amount,balance_after,idempotency_key,description,metadata
  ) values (
    p_workspace_id,p_actor_user_id,p_entry_type,p_amount,v_new_balance,
    p_idempotency_key,coalesce(p_description,''),p_metadata
  ) returning id into v_ledger_id;

  update public.workspace_credit_accounts
  set balance=v_new_balance,updated_at=now()
  where workspace_id=p_workspace_id;

  return jsonb_build_object(
    'transaction_id',v_ledger_id,'workspace_id',p_workspace_id,
    'amount',p_amount,'entry_type',p_entry_type,
    'balance',v_new_balance,'idempotent_replay',false
  );
end;
$$;

revoke all on function public.apply_workspace_credit_transaction(text,bigint,text,text,uuid,text,jsonb)
  from public, anon, authenticated;
grant execute on function public.apply_workspace_credit_transaction(text,bigint,text,text,uuid,text,jsonb)
  to service_role;