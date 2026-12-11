-- Add Fieldnote research workspaces without changing existing holdings or history.
-- The existing portfolio_data user_id RLS policies apply to this new column.
alter table public.portfolio_data
  add column if not exists research_records jsonb not null default '[]'::jsonb;

