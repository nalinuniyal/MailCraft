-- Rose is now the default accent colour for new users.
-- People who already picked a colour keep it.
alter table public.user_preferences alter column accent set default 'rose';
