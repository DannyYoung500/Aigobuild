-- Workspace credit ledger schema/security regression checks.
-- Run against a Supabase database after applying the workspace credit migration.

do $$
declare
  v_rls_accounts boolean;
  v_rls_ledger boolean;
  v_fn_security_definer boolean;
  v_fn_config text[];
  v_service_exec boolean;
  v_auth_exec boolean;
  v_member_read_policy boolean;
  v_append_only_trigger boolean;
begin
  select c.relrowsecurity into v_rls_accounts
  from pg_class c where c.oid='public.workspace_credit_accounts'::regclass;
  if not coalesce(v_rls_accounts, false) then
    raise exception 'workspace_credit_accounts must have RLS enabled';
  end if;

  select c.relrowsecurity into v_rls_ledger
  from pg_class c where c.oid='public.workspace_credit_ledger'::regclass;
  if not coalesce(v_rls_ledger, false) then
    raise exception 'workspace_credit_ledger must have RLS enabled';
  end if;

  select p.prosecdef, p.proconfig
    into v_fn_security_definer, v_fn_config
  from pg_proc p
  where p.oid='public.apply_workspace_credit_transaction(text,bigint,text,text,uuid,text,jsonb)'::regprocedure;
  if not coalesce(v_fn_security_definer, false) then
    raise exception 'credit transaction function must be SECURITY DEFINER';
  end if;
  if not ('search_path=""' = any(coalesce(v_fn_config, array[]::text[]))) then
    raise exception 'credit transaction function must use an empty search_path';
  end if;

  select has_function_privilege('service_role',
    'public.apply_workspace_credit_transaction(text,bigint,text,text,uuid,text,jsonb)',
    'EXECUTE') into v_service_exec;
  select has_function_privilege('authenticated',
    'public.apply_workspace_credit_transaction(text,bigint,text,text,uuid,text,jsonb)',
    'EXECUTE') into v_auth_exec;
  if not v_service_exec then
    raise exception 'service_role must be able to execute the credit transaction function';
  end if;
  if v_auth_exec then
    raise exception 'authenticated users must not execute the credit transaction function directly';
  end if;

  select exists (
    select 1 from pg_policies
    where schemaname='public'
      and tablename='workspace_credit_accounts'
      and cmd='SELECT'
      and roles @> array['authenticated']::name[]
  ) into v_member_read_policy;
  if not v_member_read_policy then
    raise exception 'workspace credit account read policy is missing';
  end if;

  select exists (
    select 1 from pg_trigger
    where tgrelid='public.workspace_credit_ledger'::regclass
      and tgname='workspace_credit_ledger_append_only'
      and not tgisinternal
  ) into v_append_only_trigger;
  if not v_append_only_trigger then
    raise exception 'append-only ledger trigger is missing';
  end if;
end;
$$;
