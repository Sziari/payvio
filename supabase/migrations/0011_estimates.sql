-- Estimates: priced proposals sent to the client to accept (optionally with an e-signature).
-- An accepted estimate can become the job's schedule of values.

create table public.estimates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  number int not null,                          -- #1, #2... per company
  name text not null check (length(trim(name)) > 0),
  status text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'declined', 'void')),
  rows jsonb not null default '[]'::jsonb,       -- items, groups and % fees
  payment_schedule jsonb,                        -- [{description, percent}] or null
  summary text,
  terms text,
  cover_page boolean not null default false,
  require_signature boolean not null default false,
  expires_on date,
  files jsonb not null default '[]'::jsonb,      -- [{name, path, mime, size}] in the estimate-files bucket
  amount_cents bigint not null default 0,
  public_token text not null unique,
  sent_at timestamptz,
  sent_to text,
  viewed_at timestamptz,
  accepted_at timestamptz,
  accepted_by_name text,
  declined_at timestamptz,
  decline_reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number)
);
create index estimates_job_idx on public.estimates(job_id, number);

alter table public.estimates enable row level security;
create policy "members read" on public.estimates for select using (public.is_member(company_id));
create policy "members insert" on public.estimates for insert with check (public.is_member(company_id));
create policy "members update" on public.estimates for update using (public.is_member(company_id)) with check (public.is_member(company_id));
create policy "members delete drafts" on public.estimates for delete using (public.is_member(company_id) and status = 'draft');

grant select, insert, update, delete on public.estimates to authenticated;
grant all on public.estimates to service_role;
revoke all on public.estimates from anon;

-- Attachments (plans, photos, PDFs): private bucket, only the server reads and writes it
insert into storage.buckets (id, name, public) values ('estimate-files', 'estimate-files', false) on conflict (id) do nothing;
