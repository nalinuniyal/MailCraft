-- Sendable: admin-only views of who uses the workspace (Settings → Users and Activity log).
-- Reads auth.users and the auth audit log through security-definer functions that
-- refuse anyone who isn't in app_admins. Safe to run more than once.

create or replace function public.admin_list_users()
returns table (
  id uuid, email text, first_name text, last_name text, display_name text,
  created_at timestamptz, last_sign_in_at timestamptz, confirmed boolean,
  is_admin boolean, emails bigint, ai_requests_30d bigint, last_active_at timestamptz
)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_app_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select u.id, u.email::text, p.first_name, p.last_name, p.display_name,
           u.created_at, u.last_sign_in_at, (u.email_confirmed_at is not null),
           exists (select 1 from public.app_admins a where a.user_id = u.id),
           (select count(*) from public.projects pr where pr.user_id = u.id),
           (select count(*) from public.ai_usage au where au.user_id = u.id and au.created_at > now() - interval '30 days'),
           greatest(u.last_sign_in_at, (select max(l.created_at) from public.activity_log l where l.user_id = u.id))
    from auth.users u
    left join public.profiles p on p.id = u.id
    order by u.created_at desc;
end;
$$;

-- Sign-ups, sign-ins and other account events from the auth audit log, plus in-app activity.
create or replace function public.admin_user_log(p_limit integer default 200, p_user uuid default null)
returns table (at timestamptz, user_id uuid, email text, source text, action text, details jsonb)
language plpgsql stable security definer set search_path = public, auth as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 200), 1), 1000);
begin
  if not public.is_app_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select * from (
      select a.created_at, nullif(a.payload ->> 'actor_id', '')::uuid, coalesce(a.payload ->> 'actor_username', ''),
             'account'::text, coalesce(a.payload ->> 'action', 'unknown'),
             jsonb_build_object('provider', a.payload -> 'traits' ->> 'provider')
      from auth.audit_log_entries a
      where (p_user is null or a.payload ->> 'actor_id' = p_user::text)
        and coalesce(a.payload ->> 'action', '') not in ('token_refreshed', 'token_revoked')
      union all
      select l.created_at, l.user_id, coalesce(u.email::text, ''), 'app'::text, l.action, l.details
      from public.activity_log l
      left join auth.users u on u.id = l.user_id
      where (p_user is null or l.user_id = p_user)
    ) x
    order by 1 desc
    limit lim;
end;
$$;

revoke all on function public.admin_list_users() from public;
revoke all on function public.admin_user_log(integer, uuid) from public;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_user_log(integer, uuid) to authenticated;
