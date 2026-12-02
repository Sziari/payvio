-- How clients pay a company: its own payment portal link (QuickBooks Payments, Bill.com, bank portal...)
-- and free-text instructions (bank transfer details, check mailing address). Shown on its invoices.
alter table public.companies add column if not exists payment_portal_url text;
alter table public.companies add column if not exists payment_portal_label text;
alter table public.companies add column if not exists payment_instructions text;

-- Many GCs make subs submit invoices / pay apps through the GC's own system (Procore, Textura, GCPay...)
-- and pay from there. Saved per client.
alter table public.clients add column if not exists payment_portal_name text;
alter table public.clients add column if not exists payment_portal_url text;
alter table public.clients add column if not exists billing_notes text;
