-- On the invoice page, the client (GC) can say they'll pay through their own AP system and when.
-- Written only by the server from the client's link (token-checked).
alter table public.customer_invoices add column if not exists client_pay_date date;
alter table public.customer_invoices add column if not exists client_pay_reference text;
alter table public.customer_invoices add column if not exists client_pay_planned_at timestamptz;
