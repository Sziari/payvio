-- Payvio's own subscription for each company (Stripe Billing on Payvio's account).
-- Members can read it; only the server (service role, from Stripe's webhook) can write it,
-- so nobody can mark their own company as paid.
create table public.company_subscriptions (
  company_id uuid primary key references public.companies(id) on delete cascade,
  stripe_customer_id text,
  stripe_subscription_id text,
  plan text,                      -- a key from config/plans.ts
  status text,                    -- trialing, active, past_due, canceled, unpaid, incomplete...
  current_period_end timestamptz, -- next renewal
  trial_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.company_subscriptions enable row level security;
create policy "members read" on public.company_subscriptions for select using (public.is_member(company_id));
grant select on public.company_subscriptions to authenticated;
grant all on public.company_subscriptions to service_role;
revoke all on public.company_subscriptions from anon;
