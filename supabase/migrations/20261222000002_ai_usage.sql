-- Sendable: AI usage log, so admins can see consumption (Settings → AI usage). Safe to run more than once.
create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null default auth.uid(),
  provider text not null check (char_length(provider) <= 40),
  task text not null check (char_length(task) <= 40),
  model text check (char_length(model) <= 120),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  ok boolean not null default true,
  status integer,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_created_at_idx on public.ai_usage (created_at desc);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- Called by the server after each AI request; records it for the signed-in user.
create or replace function public.record_ai_usage(p_provider text, p_task text, p_model text, p_input integer, p_output integer, p_ok boolean, p_status integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.ai_usage (user_id, provider, task, model, input_tokens, output_tokens, ok, status)
  values (auth.uid(), left(p_provider, 40), left(p_task, 40), left(p_model, 120), greatest(coalesce(p_input, 0), 0), greatest(coalesce(p_output, 0), 0), coalesce(p_ok, true), p_status);
end;
$$;

-- Admins only: usage per day and provider for the last p_days days (UTC).
create or replace function public.ai_usage_summary(p_days integer default 30)
returns table (day date, provider text, requests bigint, failed bigint, input_tokens bigint, output_tokens bigint, users bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_app_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select (u.created_at at time zone 'utc')::date, u.provider, count(*), count(*) filter (where not u.ok),
           coalesce(sum(u.input_tokens), 0)::bigint, coalesce(sum(u.output_tokens), 0)::bigint, count(distinct u.user_id)
    from public.ai_usage u
    where u.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 90))
    group by 1, 2
    order by 1 desc, 2;
end;
$$;

revoke all on function public.record_ai_usage(text, text, text, integer, integer, boolean, integer) from public;
revoke all on function public.ai_usage_summary(integer) from public;
grant execute on function public.record_ai_usage(text, text, text, integer, integer, boolean, integer) to authenticated;
grant execute on function public.ai_usage_summary(integer) to authenticated;
