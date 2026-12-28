-- Keep privileged aggregation logic in the non-exposed private schema.
-- The public RPC is SECURITY INVOKER and can only call the guarded helper.

create or replace function private.owner_dashboard_summary_internal()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not private.is_platform_owner() then
    raise exception 'Platform owner access required.'
      using errcode = '42501';
  end if;

  select jsonb_build_object(
    'generated_at', now(),
    'users', (select count(*) from auth.users),
    'new_users_30d', (
      select count(*) from auth.users
      where created_at >= now() - interval '30 days'
    ),
    'active_users_30d', (
      select count(*) from auth.users
      where last_sign_in_at >= now() - interval '30 days'
    ),
    'workspaces', (select count(*) from public.workspaces),
    'projects', (select count(*) from public.projects),
    'ai_requests', (
      select count(*) from public.usage_events
      where kind = 'ai_request'
    ),
    'deployments', (select count(*) from public.deployments),
    'failed_deployments', (
      select count(*) from public.deployments
      where lower(status) in ('error', 'failed', 'canceled', 'cancelled')
    ),
    'user_growth_30d', coalesce((
      select jsonb_agg(
        jsonb_build_object('date', day::date, 'count', total)
        order by day
      )
      from (
        select date_trunc('day', created_at) as day, count(*) as total
        from auth.users
        where created_at >= now() - interval '30 days'
        group by 1
      ) as daily_users
    ), '[]'::jsonb),
    'project_growth_30d', coalesce((
      select jsonb_agg(
        jsonb_build_object('date', day::date, 'count', total)
        order by day
      )
      from (
        select date_trunc('day', created_at) as day, count(*) as total
        from public.projects
        where created_at >= now() - interval '30 days'
        group by 1
      ) as daily_projects
    ), '[]'::jsonb),
    'ai_usage_30d', coalesce((
      select jsonb_agg(
        jsonb_build_object('date', day::date, 'count', total)
        order by day
      )
      from (
        select date_trunc('day', created_at) as day, count(*) as total
        from public.usage_events
        where kind = 'ai_request'
          and created_at >= now() - interval '30 days'
        group by 1
      ) as daily_ai
    ), '[]'::jsonb),
    'recent_activity', coalesce((
      select jsonb_agg(item order by created_at desc)
      from (
        select
          jsonb_build_object(
            'actor_email', actor_email,
            'action', action,
            'target', target,
            'created_at', created_at
          ) as item,
          created_at
        from public.workspace_activity
        order by created_at desc
        limit 12
      ) as activity_rows
    ), '[]'::jsonb)
  )
  into result;

  return result;
end;
$$;

revoke all on function private.owner_dashboard_summary_internal() from public, anon;
grant execute on function private.owner_dashboard_summary_internal() to authenticated;

create or replace function public.owner_dashboard_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.owner_dashboard_summary_internal();
$$;

revoke all on function public.owner_dashboard_summary() from public, anon;
grant execute on function public.owner_dashboard_summary() to authenticated;
