-- Sendable round 4: names and photos on profiles, test data tables for personalised emails. Safe to run more than once.

alter table public.profiles add column if not exists first_name text check (char_length(first_name) <= 60);
alter table public.profiles add column if not exists last_name text check (char_length(last_name) <= 60);
-- avatar_url holds a small resized image as a data: URL (about 20-60 KB), so no storage bucket is needed.
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_avatar_url_size') then
    alter table public.profiles add constraint profiles_avatar_url_size
      check (avatar_url is null or (char_length(avatar_url) <= 400000 and (avatar_url like 'data:image/%' or avatar_url like 'https://%')));
  end if;
end $$;

-- Test data for personalised emails: like a data extension or audience export, used only for previews.
create table if not exists public.data_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  columns jsonb not null default '[]'::jsonb check (jsonb_typeof(columns) = 'array' and jsonb_array_length(columns) <= 60),
  rows jsonb not null default '[]'::jsonb check (jsonb_typeof(rows) = 'array' and jsonb_array_length(rows) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (octet_length(rows::text) <= 2097152)
);
create index if not exists data_sets_user_idx on public.data_sets (user_id, updated_at desc);

drop trigger if exists data_sets_updated_at on public.data_sets;
create trigger data_sets_updated_at before update on public.data_sets
  for each row execute function public.set_updated_at();

alter table public.data_sets enable row level security;
drop policy if exists "data_sets: read own" on public.data_sets;
drop policy if exists "data_sets: insert own" on public.data_sets;
drop policy if exists "data_sets: update own" on public.data_sets;
drop policy if exists "data_sets: delete own" on public.data_sets;
create policy "data_sets: read own" on public.data_sets for select to authenticated using (user_id = (select auth.uid()));
create policy "data_sets: insert own" on public.data_sets for insert to authenticated with check (user_id = (select auth.uid()));
create policy "data_sets: update own" on public.data_sets for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "data_sets: delete own" on public.data_sets for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.data_sets from anon;
grant select, insert, update, delete on public.data_sets to authenticated;

-- Figma personal access token per account, encrypted by the app (design import from a Figma link).
create table if not exists public.figma_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  token_enc text not null check (char_length(token_enc) <= 2000),
  figma_user text check (char_length(figma_user) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists figma_settings_updated_at on public.figma_settings;
create trigger figma_settings_updated_at before update on public.figma_settings
  for each row execute function public.set_updated_at();

alter table public.figma_settings enable row level security;
drop policy if exists "figma: read own" on public.figma_settings;
drop policy if exists "figma: insert own" on public.figma_settings;
drop policy if exists "figma: update own" on public.figma_settings;
drop policy if exists "figma: delete own" on public.figma_settings;
create policy "figma: read own" on public.figma_settings for select to authenticated using (user_id = (select auth.uid()));
create policy "figma: insert own" on public.figma_settings for insert to authenticated with check (user_id = (select auth.uid()));
create policy "figma: update own" on public.figma_settings for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "figma: delete own" on public.figma_settings for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.figma_settings from anon;
grant select, insert, update, delete on public.figma_settings to authenticated;
