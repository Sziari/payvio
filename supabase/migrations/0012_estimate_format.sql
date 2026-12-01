-- How the estimate is shown to the client (which columns, payment schedule, $0 items).
alter table public.estimates add column if not exists format jsonb not null default '{}'::jsonb;
