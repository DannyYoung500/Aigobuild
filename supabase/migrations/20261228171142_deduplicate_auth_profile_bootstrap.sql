-- Remove the duplicate Supabase Auth profile bootstrap and harden the retained trigger.
-- The public trigger is the canonical bootstrap used by the application migrations.
-- Keep profile creation idempotent and use an empty search_path in this SECURITY DEFINER function.

create or replace function public.handle_new_aigobuild_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Builder'
    ), 80)
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

revoke all on function public.handle_new_aigobuild_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
drop function if exists private.handle_new_auth_user();
