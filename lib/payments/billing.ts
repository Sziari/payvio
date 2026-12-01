import "server-only";
import type Stripe from "stripe";
import { plans, subscriptionConfig, type PlanKey } from "@/config/plans";
import { appUrl } from "@/lib/env";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { stripe } from "./stripe";

// Payvio's own subscriptions (Stripe Billing on Payvio's Stripe account, not the companies' accounts).
// Everything sets itself up: products, prices and the billing portal are created in Stripe the first time they're needed.

type PlanPrice = { id: string; amountCents: number; interval: string; lookupKey: string | null };
let priceCache: Record<string, PlanPrice | null> | null = null;

/** Each plan's Stripe price, creating the product and price the first time. */
export async function ensurePlanPrices(): Promise<Record<string, PlanPrice | null>> {
  if (priceCache) return priceCache;
  const out: Record<string, PlanPrice | null> = {};
  for (const p of plans) {
    try {
      const envId = process.env[p.priceEnv]?.trim();
      let price: Stripe.Price | undefined;
      if (envId) price = await stripe().prices.retrieve(envId);
      else {
        price = (await stripe().prices.list({ lookup_keys: [p.lookupKey], active: true, limit: 1 })).data[0];
        if (!price) {
          const product = await stripe().products.create({ name: `Payvio ${p.name}`, description: p.description, metadata: { payvio_plan: p.key } });
          price = await stripe().prices.create({
            product: product.id,
            currency: "usd",
            unit_amount: p.amountCents,
            recurring: { interval: p.interval as Stripe.PriceCreateParams.Recurring.Interval },
            lookup_key: p.lookupKey,
            metadata: { payvio_plan: p.key },
          });
        }
      }
      out[p.key] = { id: price.id, amountCents: price.unit_amount ?? 0, interval: price.recurring?.interval ?? "month", lookupKey: price.lookup_key ?? null };
    } catch (e) {
      console.error("Stripe price setup failed for", p.key, e instanceof Error ? e.message : e);
      out[p.key] = null;
    }
  }
  if (Object.values(out).every(Boolean)) priceCache = out;
  return out;
}

/** Which plan a Stripe price belongs to (by our lookup key, env price id, or product metadata). */
export function planForPrice(price: Pick<Stripe.Price, "id" | "lookup_key" | "metadata"> | null | undefined): PlanKey | null {
  if (!price) return null;
  const byMeta = plans.find((p) => p.key === price.metadata?.payvio_plan);
  if (byMeta) return byMeta.key;
  return plans.find((p) => p.lookupKey === price.lookup_key || process.env[p.priceEnv]?.trim() === price.id)?.key ?? null;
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
  const price = (await ensurePlanPrices())[plan];
  if (!price) throw new Error("That plan isn't available right now.");
  const row = await subscriptionRow(companyId);
  const customer = await ensureCustomer(companyId, companyName, email);
  const firstTime = !row?.stripe_subscription_id;
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    line_items: [{ price: price.id, quantity: 1 }],
    subscription_data: {
      metadata: { payvio_company_id: companyId },
      ...(firstTime && subscriptionConfig.trialDays > 0 ? { trial_period_days: subscriptionConfig.trialDays } : {}),
    },
    metadata: { payvio_company_id: companyId },
    allow_promotion_codes: true,
    success_url: `${appUrl()}/settings/subscriptions?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl()}/settings/subscriptions`,
  });
  if (!session.url) throw new Error("Stripe didn't return a checkout page.");
  return session.url;
}

/** Payvio's billing-portal settings in Stripe (created once): change card, switch plan, receipts, cancel. */
async function portalConfiguration(): Promise<string> {
  const existing = (await stripe().billingPortal.configurations.list({ limit: 20 })).data.find((c) => c.metadata?.payvio === "1" && c.active);
  if (existing) return existing.id;
  const prices = await ensurePlanPrices();
  const byProduct = new Map<string, string[]>();
  for (const pr of Object.values(prices)) {
    if (!pr) continue;
    const full = await stripe().prices.retrieve(pr.id);
    const product = typeof full.product === "string" ? full.product : full.product.id;
    byProduct.set(product, [...(byProduct.get(product) ?? []), pr.id]);
  }
  const config = await stripe().billingPortal.configurations.create({
    business_profile: { headline: "Payvio billing" },
    features: {
      customer_update: { enabled: true, allowed_updates: ["email", "address", "name"] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
      subscription_update: {
        enabled: byProduct.size > 0,
        default_allowed_updates: ["price"],
        proration_behavior: "create_prorations",
        products: [...byProduct.entries()].map(([product, ids]) => ({ product, prices: ids })),
      },
    },
    metadata: { payvio: "1" },
  });
  return config.id;
}

/** Stripe's billing portal for the company. */
export async function billingPortal(companyId: string): Promise<string> {
  const row = await subscriptionRow(companyId);
  if (!row?.stripe_customer_id) throw new Error("No billing account yet.");
  const session = await stripe().billingPortal.sessions.create({
    customer: row.stripe_customer_id,
    configuration: await portalConfiguration(),
    return_url: `${appUrl()}/settings/subscriptions`,
  });
  return session.url;
}

const iso = (s: number | null | undefined) => (s ? new Date(s * 1000).toISOString() : null);

/** Save a subscription's latest state. */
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
      plan: planForPrice(item?.price),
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

/** After checkout: confirm with Stripe (no webhook needed). The session must belong to this company. */
export async function syncFromCheckoutSession(companyId: string, sessionId: string): Promise<void> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return;
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.metadata?.payvio_company_id !== companyId || session.mode !== "subscription") return;
  const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  if (subId) await syncSubscription(await stripe().subscriptions.retrieve(subId));
}

/** Refresh from Stripe (plan changes or cancellations made in the billing portal). */
export async function refreshSubscription(companyId: string): Promise<void> {
  const row = await subscriptionRow(companyId);
  if (!row?.stripe_subscription_id) {
    // A subscription started but not saved yet (e.g. the browser closed before returning): look it up by customer
    if (!row?.stripe_customer_id) return;
    const latest = (await stripe().subscriptions.list({ customer: row.stripe_customer_id, status: "all", limit: 1 })).data[0];
    if (latest) await syncSubscription(latest);
    return;
  }
  await syncSubscription(await stripe().subscriptions.retrieve(row.stripe_subscription_id));
}
