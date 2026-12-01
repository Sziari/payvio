-- Invoice tracking: how it was sent, how often the client opened it, and how it was paid.
alter table public.customer_invoices add column if not exists sent_method text;      -- payvio_email, own_email, other
alter table public.customer_invoices add column if not exists view_count int not null default 0;
alter table public.customer_invoices add column if not exists last_viewed_at timestamptz;
alter table public.customer_invoices add column if not exists paid_method text;      -- recorded, online, bank_match
alter table public.customer_invoices add column if not exists paid_bank_txn_id text; -- the bank deposit it was matched to
