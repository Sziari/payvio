-- Row Level Security checks: two companies must never see each other's data.
\set ON_ERROR_STOP on

insert into auth.users values
  ('11111111-1111-1111-1111-111111111111', 'alice@a.test'),
  ('22222222-2222-2222-2222-222222222222', 'bob@b.test');

-- Alice signs up and creates Company A
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select public.create_company('Advance Concrete') as a_id \gset
insert into public.jobs (company_id, name, address, city) values (:'a_id', 'Dixon', '2700 Plaza Ct', 'Dixon');
-- Invoices are written by the server (service role), never directly by users
reset role;
insert into public.invoices (company_id, vendor_name, total_cents) values (:'a_id', 'CalPortland', 214560);
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  if (select count(*) from public.invoices) <> 1 then raise exception 'FAIL: member cannot read own invoice'; end if;
  begin
    update public.invoices set status = 'Approved', approvals = '[{"role":"owner"}]';
    raise exception 'FAIL: member changed an invoice directly';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.invoices (company_id, vendor_name) select company_id, 'x' from public.invoices limit 1;
    raise exception 'FAIL: member created an invoice directly';
  exception when insufficient_privilege then null;
  end;
end $$;
insert into storage.objects (bucket_id, name) values ('invoices', :'a_id' || '/inv1.pdf');

-- Bob signs up and creates Company B
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select public.create_company('Advance Concrete') as b_id \gset

do $$ begin
  if (select count(*) from public.jobs) <> 0 then raise exception 'FAIL: Bob sees Alice''s jobs'; end if;
  if (select count(*) from public.invoices) <> 0 then raise exception 'FAIL: Bob sees Alice''s invoices'; end if;
  if (select count(*) from public.companies) <> 1 then raise exception 'FAIL: Bob sees other companies'; end if;
  if (select count(*) from storage.objects) <> 0 then raise exception 'FAIL: Bob sees Alice''s files'; end if;
  if (select inbound_slug from public.companies) !~ '^advance-concrete-[a-z2-9]{6}$' then raise exception 'FAIL: invoice address has no random code'; end if;
end $$;

-- Bob cannot write into Alice's company
do $$ begin
  begin
    insert into public.jobs (company_id, name) select id, 'hack' from public.companies limit 0; -- no rows visible
    perform 1;
  end;
end $$;
\set ON_ERROR_STOP off
insert into public.jobs (company_id, name) values (:'a_id', 'hack');
insert into storage.objects (bucket_id, name) values ('invoices', :'a_id' || '/evil.pdf');
insert into storage.objects (bucket_id, name) values ('invoices', 'not-a-uuid/evil.pdf');
\set ON_ERROR_STOP on
\set ON_ERROR_STOP off
update public.invoices set total_cents = 0 where company_id = :'a_id';
\set ON_ERROR_STOP on
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  if (select count(*) from public.jobs where name = 'hack') <> 0 then raise exception 'FAIL: cross-company insert'; end if;
  if (select total_cents from public.invoices limit 1) <> 214560 then raise exception 'FAIL: cross-company update'; end if;
  if (select count(*) from storage.objects) <> 1 then raise exception 'FAIL: cross-company upload'; end if;
end $$;

-- Emails received are private to each company and written only by the server
reset role;
insert into public.inbound_messages (company_id, subject) values (:'a_id', 'Gmail Forwarding Confirmation 482910');
set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ begin
  if (select count(*) from public.inbound_messages) <> 0 then raise exception 'FAIL: Bob sees Alice''s emails'; end if;
  begin
    insert into public.inbound_messages (company_id, subject) select id, 'x' from public.companies limit 1;
    raise exception 'FAIL: user wrote an inbound email record';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  if (select count(*) from public.inbound_messages) <> 1 then raise exception 'FAIL: Alice cannot see her emails'; end if;
  if (select count(distinct inbound_slug) from public.companies) <> 1 then raise exception 'FAIL: visibility'; end if;
end $$;

-- Customer invoices (billing): private per company; sent invoices can't be deleted
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into public.customer_invoices (company_id, number, status, bill_to_name, public_token)
  values (:'a_id', 1, 'sent', 'Summit GC', 'tok_aaaaaaaaaaaaaaaaaaaaaaaa');
delete from public.customer_invoices where number = 1;
do $$ begin
  if (select count(*) from public.customer_invoices) <> 1 then raise exception 'FAIL: sent customer invoice was deleted'; end if;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
update public.customer_invoices set status = 'paid';
do $$ begin
  if (select count(*) from public.customer_invoices) <> 0 then raise exception 'FAIL: Bob sees Alice''s customer invoices'; end if;
end $$;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  if (select status from public.customer_invoices limit 1) <> 'sent' then raise exception 'FAIL: Bob changed Alice''s customer invoice'; end if;
end $$;

-- Clients: private per company
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into public.clients (company_id, name, client_type) values (:'a_id', 'Summit GC', 'General contractor');
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
update public.clients set name = 'Hacked';
do $$ begin
  if (select count(*) from public.clients) <> 0 then raise exception 'FAIL: Bob sees Alice''s clients'; end if;
end $$;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  if (select name from public.clients limit 1) <> 'Summit GC' then raise exception 'FAIL: Bob changed Alice''s client'; end if;
end $$;

-- Change orders: private per company; sent ones can't be deleted
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into public.change_orders (company_id, job_id, number, status, title, public_token)
  select :'a_id', id, 1, 'sent', 'Add bollards', 'tok_cccccccccccccccccccccccc' from public.jobs where name = 'Dixon' limit 1;
delete from public.change_orders where number = 1;
do $$ begin
  if (select count(*) from public.change_orders) <> 1 then raise exception 'FAIL: sent change order was deleted'; end if;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
update public.change_orders set status = 'approved';
do $$ begin
  if (select count(*) from public.change_orders) <> 0 then raise exception 'FAIL: Bob sees Alice''s change orders'; end if;
end $$;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  if (select status from public.change_orders limit 1) <> 'sent' then raise exception 'FAIL: Bob changed Alice''s change order'; end if;
end $$;

-- Estimates: private per company; sent ones can't be deleted
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into public.estimates (company_id, job_id, number, status, name, public_token)
  select :'a_id', id, 1, 'sent', 'Slab estimate', 'tok_eeeeeeeeeeeeeeeeeeeeeeee' from public.jobs where name = 'Dixon' limit 1;
delete from public.estimates where number = 1;
do $$ begin
  if (select count(*) from public.estimates) <> 1 then raise exception 'FAIL: sent estimate was deleted'; end if;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
update public.estimates set status = 'accepted';
do $$ begin
  if (select count(*) from public.estimates) <> 0 then raise exception 'FAIL: Bob sees Alice''s estimates'; end if;
end $$;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  if (select status from public.estimates limit 1) <> 'sent' then raise exception 'FAIL: Bob changed Alice''s estimate'; end if;
end $$;

-- Subscriptions: members can read but never write (only the server, from Stripe, can)
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  begin
    insert into public.company_subscriptions (company_id, status) select id, 'active' from public.companies limit 1;
    raise exception 'FAIL: a user marked their own company as subscribed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Secrets table is never readable by signed-in users (no table permission at all)
do $$ begin
  begin
    perform 1 from public.connection_secrets;
    raise exception 'FAIL: secrets table readable';
  exception when insufficient_privilege then null;
  end;
end $$;
\set ON_ERROR_STOP off
insert into public.connection_secrets (connection_id, company_id, encrypted) values (gen_random_uuid(), :'a_id', 'x');
\set ON_ERROR_STOP on

-- Not signed in: nothing visible
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  if (select count(*) from public.companies) <> 0 then raise exception 'FAIL: anonymous sees companies'; end if;
end $$;

reset role;
select 'ALL RLS CHECKS PASSED' as result;
