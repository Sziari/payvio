-- Customer invoices: what a subcontractor bills its GCs / clients (accounts receivable).

create table public.customer_invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  number int not null,                         -- 1, 2, 3... per company
  status text not null default 'draft' check (status in ('draft', 'sent', 'paid', 'void')),
  bill_to_name text,
  bill_to_email text,
  bill_to_address text,
  issue_date date not null default current_date,
  due_date date,
  po_number text,                              -- GC's PO / subcontract number
  line_items jsonb not null default '[]'::jsonb, -- [{description, quantity, unitPriceCents, amountCents}]
  tax_cents bigint not null default 0,
  retention_percent numeric(5,2) not null default 0,
  notes text,
  public_token text not null unique,           -- for the client's view link; long and random
  sent_at timestamptz,
  sent_to text,
  viewed_at timestamptz,
  paid_at date,
  paid_amount_cents bigint,
  voided_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number)
);
create index customer_invoices_company_idx on public.customer_invoices(company_id, created_at desc);
create index customer_invoices_job_idx on public.customer_invoices(job_id);

alter table public.customer_invoices enable row level security;
create policy "members read" on public.customer_invoices for select using (public.is_member(company_id));
create policy "members insert" on public.customer_invoices for insert with check (public.is_member(company_id));
create policy "members update" on public.customer_invoices for update using (public.is_member(company_id)) with check (public.is_member(company_id));
create policy "members delete drafts" on public.customer_invoices for delete using (public.is_member(company_id) and status = 'draft');

grant select, insert, update, delete on public.customer_invoices to authenticated;
grant all on public.customer_invoices to service_role;
revoke all on public.customer_invoices from anon;

-- Expected payments created from a sent invoice are linked to it,
-- so marking the invoice paid also marks the forecast payment received.
alter table public.expected_payments
  add column if not exists customer_invoice_id uuid references public.customer_invoices(id) on delete cascade;
create unique index if not exists expected_payments_invoice_idx
  on public.expected_payments(customer_invoice_id) where customer_invoice_id is not null;
