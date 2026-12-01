-- Online payments (Stripe Connect). Each company gets its own Stripe account; money goes to its bank.
-- Stripe ids are not secret. Stripe keys live only in the server's environment, never in the database.
alter table public.companies add column if not exists stripe_account_id text;
alter table public.companies add column if not exists stripe_charges_enabled boolean not null default false;
alter table public.companies add column if not exists stripe_details_submitted boolean not null default false;

-- Online payment progress on customer invoices (set only by the server, from Stripe's webhook)
alter table public.customer_invoices add column if not exists online_payment_status text
  check (online_payment_status is null or online_payment_status in ('processing', 'succeeded', 'failed'));
alter table public.customer_invoices add column if not exists online_payment_method text;
alter table public.customer_invoices add column if not exists online_payment_at timestamptz;
alter table public.customer_invoices add column if not exists online_payment_error text;
alter table public.customer_invoices add column if not exists stripe_payment_intent_id text;
