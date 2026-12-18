-- Sendable: light theme by default, Salesforce connections, template links.
-- Safe to run more than once.

alter table public.user_preferences alter column theme set default 'light';

-- ---------------------------------------------------------------------------
-- Salesforce connection (one per user). The client secret is encrypted by the
-- app server (AES-256-GCM, key in INTEGRATION_SECRET_KEY) before it is stored.
-- ---------------------------------------------------------------------------
create table if not exists public.salesforce_connections (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  my_domain_url text not null check (my_domain_url ~ '^https://[A-Za-z0-9.-]+\.(salesforce|force)\.com$'),
  client_id text not null check (char_length(client_id) between 1 and 300),
  client_secret_enc text not null check (char_length(client_secret_enc) <= 1000),
  agent_id text check (agent_id is null or agent_id ~ '^[A-Za-z0-9]{15,18}$'),
  folder_id text check (folder_id is null or folder_id ~ '^[A-Za-z0-9]{15,18}$'),
  org_name text check (char_length(org_name) <= 200),
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists salesforce_connections_updated_at on public.salesforce_connections;
create trigger salesforce_connections_updated_at before update on public.salesforce_connections
  for each row execute function public.set_updated_at();

alter table public.salesforce_connections enable row level security;
drop policy if exists "sf: read own" on public.salesforce_connections;
drop policy if exists "sf: insert own" on public.salesforce_connections;
drop policy if exists "sf: update own" on public.salesforce_connections;
drop policy if exists "sf: delete own" on public.salesforce_connections;
create policy "sf: read own" on public.salesforce_connections for select to authenticated using (user_id = (select auth.uid()));
create policy "sf: insert own" on public.salesforce_connections for insert to authenticated with check (user_id = (select auth.uid()));
create policy "sf: update own" on public.salesforce_connections for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "sf: delete own" on public.salesforce_connections for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.salesforce_connections from anon;

-- The Salesforce EmailTemplate an email was last sent to, so re-sending updates it.
alter table public.projects add column if not exists salesforce_template_id text
  check (salesforce_template_id is null or salesforce_template_id ~ '^[A-Za-z0-9]{15,18}$');
