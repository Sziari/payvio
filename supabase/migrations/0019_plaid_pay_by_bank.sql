-- "Pay by bank with Plaid" on the invoice link (Plaid Transfer for Platforms).
-- Each company is its own Plaid "originator". The client's (GC's) payment goes into the company's own
-- Plaid Ledger, then Payvio withdraws it to the company's bank. It never lands in Payvio's account.
alter table public.companies add column if not exists plaid_originator_id text;
alter table public.companies add column if not exists plaid_originator_status text; -- Plaid's business check: approved, under_review...

alter table public.customer_invoices add column if not exists plaid_transfer_id text;     -- the GC's ACH debit
alter table public.customer_invoices add column if not exists plaid_payout_sweep_id text; -- withdrawal to the company's bank
alter table public.customer_invoices add column if not exists plaid_payout_status text;   -- pending, posted, settled, failed, returned
alter table public.customer_invoices add column if not exists plaid_payout_error text;
create index if not exists customer_invoices_plaid_transfer_idx on public.customer_invoices(plaid_transfer_id) where plaid_transfer_id is not null;
