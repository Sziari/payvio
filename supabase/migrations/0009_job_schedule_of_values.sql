-- Schedule of values: the job's contract broken into billable lines.
-- Each line: {key, description, scheduledValueCents}. Invoices for the job bill against these lines.
alter table public.jobs add column if not exists schedule_of_values jsonb not null default '[]'::jsonb;
