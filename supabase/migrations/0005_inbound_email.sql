-- Email-in improvements.

-- 1) Unguessable invoice addresses: add a random code to each company's address
--    (ap+advance-concrete-k7q2x9@...). Existing addresses get one too.
create or replace function public.random_code(len int default 6)
returns text language sql volatile as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, len)
$$;

update public.companies
set inbound_slug = inbound_slug || '-' || public.random_code(6)
where inbound_slug !~ '-[a-z2-9]{6}$';

create or replace function public.create_company(company_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
  base_slug text;
  slug text;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  base_slug := left(trim(both '-' from regexp_replace(lower(company_name), '[^a-z0-9]+', '-', 'g')), 40);
  if base_slug = '' then base_slug := 'company'; end if;
  loop
    slug := base_slug || '-' || public.random_code(6);
    exit when not exists (select 1 from public.companies where inbound_slug = slug);
  end loop;
  insert into public.companies (name, inbound_slug) values (trim(company_name), slug) returning id into new_id;
  insert into public.company_members (company_id, user_id, email, role)
    values (new_id, auth.uid(), (select email from auth.users where id = auth.uid()), 'owner');
  return new_id;
end $$;

revoke all on function public.create_company(text) from public;
grant execute on function public.create_company(text) to authenticated;

-- 2) A log of emails received, so people can see emails that had no invoice attached
--    (for example the confirmation code Gmail or Outlook sends when setting up forwarding).
create table if not exists public.inbound_messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  from_address text,
  subject text,
  snippet text,              -- first part of the email text
  invoices_created int not null default 0,
  received_at timestamptz not null default now()
);
create index if not exists inbound_messages_company_idx on public.inbound_messages(company_id, received_at desc);

alter table public.inbound_messages enable row level security;
create policy "members read" on public.inbound_messages for select using (public.is_member(company_id));

-- Written only by the server (the email webhook)
revoke all on public.inbound_messages from anon, authenticated;
grant select on public.inbound_messages to authenticated;
grant all on public.inbound_messages to service_role;
