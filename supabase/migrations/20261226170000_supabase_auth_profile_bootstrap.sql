-- Provision a profile for every new Supabase Auth user.
-- This trigger is intentionally narrow: it creates profile defaults only.
create or replace function public.handle_new_aigobuild_user()
returns trigger
language plpgsql
security definer
set search_path = public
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

drop trigger if exists on_aigobuild_auth_user_created on auth.users;
create trigger on_aigobuild_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_aigobuild_user();

-- RLS policies remain the row-level boundary; these grants merely allow
-- authenticated clients to perform their own profile operations.
grant select, insert, update on public.profiles to authenticated;
