-- Sendable round 2: drag-and-drop designs, accent colours, AI model choice. Safe to run more than once.

-- The block-based design behind an email made in the visual builder (null for code-only emails).
alter table public.projects add column if not exists design jsonb
  check (design is null or (jsonb_typeof(design) = 'object' and octet_length(design::text) <= 1048576));

-- Accent colour for the app UI.
alter table public.user_preferences add column if not exists accent text not null default 'indigo'
  check (accent in ('indigo', 'violet', 'blue', 'sky', 'teal', 'emerald', 'amber', 'orange', 'rose', 'slate'));

-- Remember which Salesforce emails were pushed, and when.
alter table public.projects add column if not exists salesforce_pushed_at timestamptz;

-- How generic merge tags ({{ first_name }}) map to Salesforce merge fields ({!Contact.FirstName}). Null = defaults.
alter table public.salesforce_connections add column if not exists merge_map jsonb
  check (merge_map is null or (jsonb_typeof(merge_map) = 'array' and octet_length(merge_map::text) <= 20000));
