-- Keep the public owner predicate SECURITY INVOKER.
-- The private helper is not an exposed PostgREST schema; it returns only the caller's own allowlist status.
grant usage on schema private to anon;
grant execute on function private.is_platform_owner() to anon;

create or replace function public.is_platform_owner()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $owner$
  select private.is_platform_owner();
$owner$;

revoke all on function public.is_platform_owner() from public;
grant execute on function public.is_platform_owner() to anon, authenticated, service_role;
