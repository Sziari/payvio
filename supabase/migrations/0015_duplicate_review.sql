-- Possible duplicate supplier invoices: when someone checks one and says it's NOT a duplicate,
-- record who and when, so the alert goes away and the decision is on record.
alter table public.invoices add column if not exists duplicate_cleared_at timestamptz;
alter table public.invoices add column if not exists duplicate_cleared_by text;
