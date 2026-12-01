-- Change orders: extra work priced and sent to the client for approval.
-- When the client approves, the amount is added to the job's schedule of values.

create table public.change_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  number int not null,                          -- CO-1, CO-2... per company
  status text not null default 'draft' check (status in ('draft', 'sent', 'approved', 'declined', 'void')),
  title text not null check (length(trim(title)) > 0),
  description text,                             -- scope of the extra work
  line_items jsonb not null default '[]'::jsonb, -- [{description, unitCostCents, quantity, unit, markupPercent}]
  sov_lines jsonb not null default '[]'::jsonb,  -- added to the prime contract on approval: [{description, amountCents}]
  amount_cents bigint not null default 0,         -- change order total (with markup)
  days_added int check (days_added is null or days_added between -365 and 365),
  public_token text not null unique,            -- the client's approval link; long and random
  sent_at timestamptz,
  sent_to text,
  viewed_at timestamptz,
  approved_at timestamptz,
  approved_by_name text,                        -- name typed by the client when approving
  declined_at timestamptz,
  decline_reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number)
);
create index change_orders_job_idx on public.change_orders(job_id, number);

alter table public.change_orders enable row level security;
create policy "members read" on public.change_orders for select using (public.is_member(company_id));
create policy "members insert" on public.change_orders for insert with check (public.is_member(company_id));
create policy "members update" on public.change_orders for update using (public.is_member(company_id)) with check (public.is_member(company_id));
create policy "members delete drafts" on public.change_orders for delete using (public.is_member(company_id) and status = 'draft');

grant select, insert, update, delete on public.change_orders to authenticated;
grant all on public.change_orders to service_role;
revoke all on public.change_orders from anon;
