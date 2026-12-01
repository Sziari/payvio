-- Business details shown on invoices, and the company logo.
alter table public.companies add column if not exists logo_path text;
alter table public.companies add column if not exists email text;
alter table public.companies add column if not exists show_email_on_documents boolean not null default true;
alter table public.companies add column if not exists address2 text;   -- apt / suite / unit
alter table public.companies add column if not exists zip text;
alter table public.companies add column if not exists license_number text; -- e.g. CSLB license #

-- Invoice defaults
alter table public.companies add column if not exists default_invoice_memo text;
alter table public.companies add column if not exists default_payment_terms_days int
  check (default_payment_terms_days is null or default_payment_terms_days between 0 and 365);
alter table public.companies add column if not exists default_retention_percent numeric(5,2)
  check (default_retention_percent is null or default_retention_percent between 0 and 50);

-- Private bucket for logos; only the server (service role) reads and writes it.
insert into storage.buckets (id, name, public)
values ('company-logos', 'company-logos', false)
on conflict (id) do nothing;
