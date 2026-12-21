-- Sendable: per-account mail server for test sends, so no redeploy is needed. Safe to run more than once.
create table if not exists public.smtp_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  host text not null check (host ~ '^[A-Za-z0-9.-]{1,253}$'),
  port integer not null default 587 check (port between 1 and 65535),
  secure boolean not null default false,
  username text check (char_length(username) <= 320),
  password_enc text check (char_length(password_enc) <= 2000),
  from_address text not null check (char_length(from_address) between 3 and 320),
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists smtp_settings_updated_at on public.smtp_settings;
create trigger smtp_settings_updated_at before update on public.smtp_settings
  for each row execute function public.set_updated_at();

alter table public.smtp_settings enable row level security;
drop policy if exists "smtp: read own" on public.smtp_settings;
drop policy if exists "smtp: insert own" on public.smtp_settings;
drop policy if exists "smtp: update own" on public.smtp_settings;
drop policy if exists "smtp: delete own" on public.smtp_settings;
create policy "smtp: read own" on public.smtp_settings for select to authenticated using (user_id = (select auth.uid()));
create policy "smtp: insert own" on public.smtp_settings for insert to authenticated with check (user_id = (select auth.uid()));
create policy "smtp: update own" on public.smtp_settings for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "smtp: delete own" on public.smtp_settings for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.smtp_settings from anon;
grant select, insert, update, delete on public.smtp_settings to authenticated;
