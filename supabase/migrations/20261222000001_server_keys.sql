-- Sendable: server keys (such as AI keys) that admins add in the app instead of the hosting settings.
-- Values are stored encrypted by the server; the database never sees them in plain text.
-- Make yourself an admin once, in the SQL Editor:
--   insert into public.app_admins (user_id) select id from auth.users where email = 'you@example.com' on conflict do nothing;
-- Safe to run more than once.
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;

create table if not exists public.app_secrets (
  name text primary key check (name ~ '^[A-Z][A-Z0-9_]{1,63}$'),
  value_enc text not null check (char_length(value_enc) <= 4000),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;

create or replace function public.is_app_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid());
$$;

-- Returns only encrypted values; only the server can decrypt them.
create or replace function public.get_app_secrets()
returns table (name text, value_enc text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.name, s.value_enc, s.updated_at from public.app_secrets s;
$$;

create or replace function public.set_app_secret(p_name text, p_value_enc text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_app_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.app_secrets (name, value_enc, updated_by, updated_at) values (p_name, p_value_enc, auth.uid(), now())
  on conflict (name) do update set value_enc = excluded.value_enc, updated_by = excluded.updated_by, updated_at = now();
end;
$$;

create or replace function public.delete_app_secret(p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_app_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from public.app_secrets where name = p_name;
end;
$$;

revoke all on function public.is_app_admin() from public;
revoke all on function public.get_app_secrets() from public;
revoke all on function public.set_app_secret(text, text) from public;
revoke all on function public.delete_app_secret(text) from public;
grant execute on function public.is_app_admin() to authenticated;
grant execute on function public.get_app_secrets() to anon, authenticated;
grant execute on function public.set_app_secret(text, text) to authenticated;
grant execute on function public.delete_app_secret(text) to authenticated;
