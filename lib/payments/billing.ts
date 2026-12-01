import "server-only";
import type Stripe from "stripe";
import { plans, subscriptionConfig, type PlanKey } from "@/config/plans";
import { appUrl } from "@/lib/env";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { stripe } from "./stripe";

// Payvio's own subscriptions (Stripe Billing on Payvio's Stripe account, not the companies' accounts).

export function priceIdFor(key: string): string | null {
  const plan = plans.find((p) => p.key === key);
  return plan ? process.env[plan.priceEnv]?.trim() || null : null;
}

export function planForPrice(priceId: string | null | undefined): PlanKey | null {
  if (!priceId) return null;
  return plans.find((p) => process.env[p.priceEnv]?.trim() === priceId)?.key ?? null;
}

/** Price shown on each plan card, read from Stripe so it's always right. */
export async function planPrices(): Promise<Record<string, { amountCents: number; interval: string } | null>> {
  const out: Record<string, { amountCents: number; interval: string } | null> = {};
  for (const p of plans) {
    const id = priceIdFor(p.key);
    if (!id) {
      out[p.key] = null;
      continue;
    }
    try {
      const price = await stripe().prices.retrieve(id);
      out[p.key] = { amountCents: price.unit_amount ?? 0, interval: price.recurring?.interval ?? "month" };
    } catch {
      out[p.key] = null;
    }
  }
  return out;
}

async function subscriptionRow(companyId: string) {
  const { data } = await createSupabaseAdmin().from("company_subscriptions").select("*").eq("company_id", companyId).maybeSingle();
  return data as { stripe_customer_id: string | null; stripe_subscription_id: string | null; status: string | null } | null;
}

/** The company's Stripe customer (created the first time). */
async function ensureCustomer(companyId: string, companyName: string, email: string | null): Promise<string> {
  const row = await subscriptionRow(companyId);
  if (row?.stripe_customer_id) return row.stripe_customer_id;
  const customer = await stripe().customers.create({ name: companyName, ...(email ? { email } : {}), metadata: { payvio_company_id: companyId } });
  await createSupabaseAdmin()
    .from("company_subscriptions")
    .upsert({ company_id: companyId, stripe_customer_id: customer.id, updated_at: new Date().toISOString() }, { onConflict: "company_id" });
  return customer.id;
}

/** Stripe's checkout page for starting a plan. First-time subscribers get the free trial. */
export async function subscriptionCheckout(companyId: string, companyName: string, email: string | null, plan: string): Promise<string> {
  const price = priceIdFor(plan);
  if (!price) throw new Error("That plan doesn't have a price in Stripe yet.");
  const row = await subscriptionRow(companyId);
  const customer = await ensureCustomer(companyId, companyName, email);
  const firstTime = !row?.stripe_subscription_id;
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    line_items: [{ price, quantity: 1 }],
    subscription_data: {
      metadata: { payvio_company_id: companyId },
      ...(firstTime && subscriptionConfig.trialDays > 0 ? { trial_period_days: subscriptionConfig.trialDays } : {}),
    },
    metadata: { payvio_company_id: companyId },
    allow_promotion_codes: true,
    success_url: `${appUrl()}/settings/subscriptions?checkout=success`,
    cancel_url: `${appUrl()}/settings/subscriptions`,
  });
  if (!session.url) throw new Error("Stripe didn't return a checkout page.");
  return session.url;
}

/** Stripe's billing portal: change card, switch plan, see receipts, cancel. */
export async function billingPortal(companyId: string): Promise<string> {
  const row = await subscriptionRow(companyId);
  if (!row?.stripe_customer_id) throw new Error("No billing account yet.");
  const session = await stripe().billingPortal.sessions.create({ customer: row.stripe_customer_id, return_url: `${appUrl()}/settings/subscriptions` });
  return session.url;
}

const iso = (s: number | null | undefined) => (s ? new Date(s * 1000).toISOString() : null);

/** Save a subscription's latest state (called from the webhook). */
export async function syncSubscription(sub: Stripe.Subscription): Promise<void> {
  const db = createSupabaseAdmin();
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  let companyId = sub.metadata?.payvio_company_id ?? null;
  if (!companyId) {
    const { data } = await db.from("company_subscriptions").select("company_id").eq("stripe_customer_id", customerId).maybeSingle();
    companyId = data?.company_id ?? null;
  }
  if (!companyId) return;
  const item = sub.items?.data?.[0];
  await db.from("company_subscriptions").upsert(
    {
      company_id: companyId,
      stripe_customer_id: customerId,
      stripe_subscription_id: sub.id,
      plan: planForPrice(item?.price?.id),
      status: sub.status,
      // Newer Stripe API versions keep the period on the subscription item
      current_period_end: iso((item as unknown as { current_period_end?: number })?.current_period_end ?? (sub as unknown as { current_period_end?: number }).current_period_end),
      trial_end: iso(sub.trial_end),
      cancel_at_period_end: !!sub.cancel_at_period_end,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "company_id" },
  );
}
