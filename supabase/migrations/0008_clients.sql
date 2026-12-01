-- Clients: who a job is for (GCs, homeowners, property managers...). Private to each company.

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  email text,
  client_type text,
  additional_emails text[] not null default '{}',
  address text,
  phone text,
  created_at timestamptz not null default now()
);
create index clients_company_idx on public.clients(company_id, name);

alter table public.clients enable row level security;
create policy "members read" on public.clients for select using (public.is_member(company_id));
create policy "members insert" on public.clients for insert with check (public.is_member(company_id));
create policy "members update" on public.clients for update using (public.is_member(company_id)) with check (public.is_member(company_id));

grant select, insert, update on public.clients to authenticated;
grant all on public.clients to service_role;
revoke all on public.clients from anon;

alter table public.jobs add column if not exists client_id uuid references public.clients(id) on delete set null;
create index if not exists jobs_client_idx on public.jobs(client_id);

-- Turn the client names already typed on jobs into client records, and link them.
insert into public.clients (company_id, name, client_type)
select distinct on (company_id, lower(trim(customer))) company_id, trim(customer), 'General contractor'
from public.jobs
where customer is not null and trim(customer) <> ''
order by company_id, lower(trim(customer)), created_at;

update public.jobs j set client_id = c.id
from public.clients c
where j.client_id is null and c.company_id = j.company_id and lower(c.name) = lower(trim(j.customer));
