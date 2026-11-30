-- Invoices can only be created, changed or deleted by the server (service role).
-- The app checks the person's role first (who can confirm, who can approve, what amount),
-- so nobody can mark their own invoice "Approved" by calling the database directly.
-- Team members can still READ their company's invoices (Row Level Security in 0001_init.sql).
revoke insert, update, delete on public.invoices from authenticated, anon;
grant select on public.invoices to authenticated;
grant all on public.invoices to service_role;
