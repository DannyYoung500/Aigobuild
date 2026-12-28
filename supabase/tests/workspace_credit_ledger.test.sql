-- Workspace credit ledger regression tests.
-- Run with a privileged test connection against a Supabase test/staging database.
-- The transaction is rolled back so no test users, workspaces, or credits persist.

begin;

do $$
declare
  v_user_id uuid := gen_random_uuid();
  v_workspace_id text := 'credit-ledger-test-' || gen_random_uuid()::text;
  v_empty_workspace_id text := 'empty-credit-ledger-test-' || gen_random_uuid()::text;
  v_result jsonb;
  v_balance bigint;
  v_ledger_count bigint;
  v_caught boolean;
  v_fn_config text[];
begin
  if not (select relrowsecurity from pg_class where oid='public.workspace_credit_accounts'::regclass) then
    raise exception 'workspace_credit_accounts must have RLS enabled';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.workspace_credit_ledger'::regclass) then
    raise exception 'workspace_credit_ledger must have RLS enabled';
  end if;

  select proconfig into v_fn_config
  from pg_proc
  where oid='public.apply_workspace_credit_transaction(text,bigint,text,text,uuid,text,jsonb)'::regprocedure;
  if not ('search_path=""' = any(coalesce(v_fn_config,array[]::text[]))) then
    raise exception 'credit RPC must use an empty search_path';
  end if;
  if not has_function_privilege('service_role',
      'public.apply_workspace_credit_transaction(text,bigint,text,text,uuid,text,jsonb)','EXECUTE') then
    raise exception 'service_role must execute credit RPC';
  end if;
  if has_function_privilege('authenticated',
      'public.apply_workspace_credit_transaction(text,bigint,text,text,uuid,text,jsonb)','EXECUTE') then
    raise exception 'authenticated must not execute credit RPC directly';
  end if;
  if has_table_privilege('authenticated','public.workspace_credit_accounts','UPDATE')
     or has_table_privilege('authenticated','public.workspace_credit_ledger','INSERT')
     or has_table_privilege('service_role','public.workspace_credit_accounts','UPDATE')
     or has_table_privilege('service_role','public.workspace_credit_ledger','UPDATE') then
    raise exception 'direct table mutation privileges must remain restricted';
  end if;

  insert into auth.users (id,aud,role,email,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
  values (v_user_id,'authenticated','authenticated',
          v_user_id::text || '@credit-test.invalid','{}'::jsonb,'{}'::jsonb,now(),now());

  perform set_config('request.jwt.claim.sub',v_user_id::text,true);

  insert into public.workspaces (id,name,owner_id)
  values (v_workspace_id,'Temporary credit ledger test',v_user_id);

  -- An unused workspace can still be deleted; its empty account cascades away.
  insert into public.workspaces (id,name,owner_id)
  values (v_empty_workspace_id,'Temporary empty workspace',v_user_id);
  delete from public.workspaces where id=v_empty_workspace_id;
  if exists (select 1 from public.workspace_credit_accounts where workspace_id=v_empty_workspace_id) then
    raise exception 'empty workspace deletion must remove its empty credit account';
  end if;

  select balance into v_balance
  from public.workspace_credit_accounts
  where workspace_id=v_workspace_id;
  if v_balance is distinct from 0 then
    raise exception 'new workspace must start with zero credits';
  end if;

  v_result := public.apply_workspace_credit_transaction(
    v_workspace_id,100,'promotional_grant','test-credit-grant-0001',
    v_user_id,'test grant','{}'::jsonb
  );
  if (v_result->>'balance')::bigint <> 100 or (v_result->>'idempotent_replay')::boolean then
    raise exception 'credit grant did not return expected initial balance';
  end if;

  perform public.apply_workspace_credit_transaction(
    v_workspace_id,-40,'usage_charge','test-credit-usage-0001',
    v_user_id,'test usage','{}'::jsonb
  );

  v_result := public.apply_workspace_credit_transaction(
    v_workspace_id,100,'promotional_grant','test-credit-grant-0001',
    v_user_id,'test grant','{}'::jsonb
  );
  if (v_result->>'balance')::bigint <> 60 or not (v_result->>'idempotent_replay')::boolean then
    raise exception 'idempotent replay must return the current account balance';
  end if;

  v_caught := false;
  begin
    perform public.apply_workspace_credit_transaction(
      v_workspace_id,100,'promotional_grant','test-credit-grant-0001',
      v_user_id,'different payload','{}'::jsonb
    );
  exception when unique_violation then
    v_caught := true;
  end;
  if not v_caught then raise exception 'reusing an idempotency key with a different payload must fail'; end if;

  v_caught := false;
  begin
    perform public.apply_workspace_credit_transaction(
      v_workspace_id,-100,'usage_charge','test-credit-insufficient-0001',
      v_user_id,'insufficient test','{}'::jsonb
    );
  exception when raise_exception then
    v_caught := true;
  end;
  if not v_caught then raise exception 'insufficient workspace credits must be rejected'; end if;

  select balance into v_balance
  from public.workspace_credit_accounts
  where workspace_id=v_workspace_id;
  if v_balance <> 60 then raise exception 'failed charge changed the workspace balance'; end if;

  select count(*) into v_ledger_count
  from public.workspace_credit_ledger
  where workspace_id=v_workspace_id;
  if v_ledger_count <> 2 then raise exception 'duplicate or failed transactions changed the ledger'; end if;

  v_caught := false;
  begin
    update public.workspace_credit_ledger
    set description='attempted mutation'
    where workspace_id=v_workspace_id;
  exception when insufficient_privilege then
    v_caught := true;
  end;
  if not v_caught then raise exception 'ledger rows must be immutable'; end if;

  v_caught := false;
  begin
    delete from public.workspaces where id=v_workspace_id;
  exception when foreign_key_violation then
    v_caught := true;
  end;
  if not v_caught then raise exception 'workspace with credit history must be retained for ledger integrity'; end if;
end;
$$;

rollback;
