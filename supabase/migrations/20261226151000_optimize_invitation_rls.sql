-- Encapsulate the invitation email comparison so the RLS predicate can
-- initialize the JWT claim once per statement rather than once per row.

create or replace function private.current_user_email_matches(target_email text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select lower(coalesce(target_email, '')) =
    lower(coalesce((select auth.jwt() ->> 'email'), ''));
$$;

revoke all on function private.current_user_email_matches(text) from public, anon;
grant execute on function private.current_user_email_matches(text) to authenticated;

alter policy workspace_invitations_select_member on public.workspace_invitations
  using (
    (select private.is_workspace_member(workspace_id))
    or (select private.current_user_email_matches(email))
    or (select private.is_platform_owner())
  );
