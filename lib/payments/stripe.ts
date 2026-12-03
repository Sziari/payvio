import "server-only";
import Stripe from "stripe";
import { appUrl } from "@/lib/env";
import { invoiceLabel, invoiceTotals, type CustomerInvoice } from "@/lib/customer-invoices";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { todayISO } from "@/lib/dates";
import { allowedMethods, platformFeeCents, paymentUpdateFromEvent, type PaymentUpdate } from "./online";
import type { Company, Job } from "@/lib/types";

// Stripe Connect: Payvio is the platform; each company has its own Stripe (Express) account and bank.
// Payments are direct charges on the company's own account, so the client's money goes straight to that
// company and on to its bank. Payvio never holds it. Stripe manages risk and covers losses (Managed Risk).

let client: Stripe | null = null;
export function stripeConfigured(): boolean {
  return !!process.env.STRIPE_SECRET_KEY;
}
export function stripe(): Stripe {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("Online payments aren't set up yet (STRIPE_SECRET_KEY is missing).");
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY.trim(), { appInfo: { name: "Payvio" } });
  return client;
}

/** Stripe's v2 API (JSON, not form-encoded). New Connect platforms must create accounts here, not with /v1/accounts. */
const STRIPE_V2_VERSION = "2026-11-18.endive";
async function stripeV2<T>(path: string, body: unknown): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("Online payments aren't set up yet (STRIPE_SECRET_KEY is missing).");
  const res = await fetch(`https://api.stripe.com${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Stripe-Version": STRIPE_V2_VERSION, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } } & T;
  if (!res.ok) throw new Error(data.error?.message ?? `Stripe returned ${res.status}`);
  return data;
}

/** Create the company's Stripe account if needed, and return the link to Stripe's setup screens. */
export async function onboardingLink(company: Company, email: string | null): Promise<{ url: string; accountId: string }> {
  let accountId = company.stripeAccountId ?? null;
  if (!accountId) {
    // Accounts v2: one account that can take payments from clients (merchant) and be paid out (recipient).
    // Express dashboard. Stripe manages risk, covers losses and charges its fees to the company (Managed Risk).
    const account = await stripeV2<{ id: string }>("/v2/core/accounts", {
      display_name: company.name,
      ...(company.email ?? email ? { contact_email: company.email ?? email } : {}),
      identity: { country: "US" },
      dashboard: "express",
      defaults: { responsibilities: { fees_collector: "stripe", losses_collector: "stripe" } },
      configuration: {
        merchant: { capabilities: { ach_debit_payments: { requested: true }, card_payments: { requested: true } } },
        recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
      },
      metadata: { payvio_company_id: company.id },
    });
    accountId = account.id;
  }
  const link = await stripeV2<{ url: string }>("/v2/core/account_links", {
    account: accountId,
    use_case: {
      type: "account_onboarding",
      account_onboarding: {
        configurations: ["merchant", "recipient"],
        refresh_url: `${appUrl()}/settings/connections?stripe=refresh`,
        return_url: `${appUrl()}/settings/connections?stripe=return`,
      },
    },
  });
  return { url: link.url, accountId };
}

/** Is the account ready to take payments? */
export async function accountStatus(accountId: string): Promise<{ chargesEnabled: boolean; detailsSubmitted: boolean }> {
  const a = await stripe().accounts.retrieve(accountId);
  return { chargesEnabled: !!a.charges_enabled, detailsSubmitted: !!a.details_submitted };
}

export async function dashboardLink(accountId: string): Promise<string> {
  return (await stripe().accounts.createLoginLink(accountId)).url;
}

/** A Stripe Checkout page for paying one invoice. The client goes there from "Pay now". */
export async function checkoutForInvoice(inv: CustomerInvoice, company: Company, job: Job | null, companyId: string): Promise<string> {
  if (!company.stripeAccountId || !company.stripeChargesEnabled) throw new Error("This company can't take online payments yet.");
  const amount = invoiceTotals(inv).amountDueCents;
  if (amount < 50) throw new Error("Nothing to pay on this invoice.");
  const methods = allowedMethods(amount);
  const fee = platformFeeCents(amount);
  const label = `Invoice ${invoiceLabel(inv.number)} from ${company.name}`;
  const metadata = { invoice_id: inv.id, company_id: companyId };
  // Direct charge: the Checkout session lives on the company's own Stripe account.
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    payment_method_types: methods,
    ...(methods.includes("us_bank_account") ? { payment_method_options: { us_bank_account: { verification_method: "automatic" } } } : {}),
    line_items: [
      {
        quantity: 1,
        price_data: { currency: "usd", unit_amount: amount, product_data: { name: label, ...(job ? { description: job.name } : {}) } },
      },
    ],
    ...(inv.billToEmail ? { customer_email: inv.billToEmail } : {}),
    payment_intent_data: {
      ...(fee > 0 ? { application_fee_amount: fee } : {}),
      description: label,
      metadata,
    },
    metadata,
    success_url: `${appUrl()}/i/${inv.publicToken}?paid=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl()}/i/${inv.publicToken}`,
  }, { stripeAccount: company.stripeAccountId });
  if (!session.url) throw new Error("Stripe didn't return a payment page.");
  return session.url;
}

/** Check Stripe's signature and turn the webhook into an event. Throws if it isn't really from Stripe. */
export function verifyWebhook(rawBody: string, signature: string | null): Stripe.Event {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET is missing.");
  if (!signature) throw new Error("No Stripe signature.");
  return stripe().webhooks.constructEvent(rawBody, signature, secret);
}

/** Apply a payment event to the invoice (and the cash forecast). Safe to run twice. */
export async function applyPaymentUpdate(u: PaymentUpdate, method: string | null, paymentIntentId: string | null): Promise<void> {
  const db = createSupabaseAdmin();
  const { data: inv } = await db.from("customer_invoices").select("id, status").eq("id", u.invoiceId).eq("company_id", u.companyId).maybeSingle();
  if (!inv || inv.status === "void") return;
  const now = new Date().toISOString();
  const online = { online_payment_method: method, stripe_payment_intent_id: paymentIntentId, updated_at: now };
  if (u.outcome === "succeeded") {
    if (inv.status === "paid") return;
    await db
      .from("customer_invoices")
      .update({ ...online, status: "paid", paid_at: todayISO(), paid_amount_cents: u.amountCents, paid_method: "online", online_payment_status: "succeeded", online_payment_at: now, online_payment_error: null })
      .eq("id", u.invoiceId)
      .eq("company_id", u.companyId);
    await db.from("expected_payments").update({ received: true }).eq("customer_invoice_id", u.invoiceId).eq("company_id", u.companyId);
  } else if (u.outcome === "processing") {
    if (inv.status === "paid") return;
    await db.from("customer_invoices").update({ ...online, online_payment_status: "processing", online_payment_at: now, online_payment_error: null }).eq("id", u.invoiceId).eq("company_id", u.companyId);
  } else {
    await db
      .from("customer_invoices")
      .update({ ...online, online_payment_status: "failed", online_payment_at: now, online_payment_error: "The bank transfer didn't go through." })
      .eq("id", u.invoiceId)
      .eq("company_id", u.companyId);
  }
}

export async function handleStripeEvent(event: Stripe.Event): Promise<string> {
  // Payvio subscriptions
  if (event.type.startsWith("customer.subscription.")) {
    const { syncSubscription } = await import("./billing");
    await syncSubscription(event.data.object as Stripe.Subscription);
    return "subscription";
  }
  if (!event.type.startsWith("checkout.session.")) return "ignored";
  const s = event.data.object as Stripe.Checkout.Session;
  if (s.mode === "subscription") {
    const subId = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
    if (subId) {
      const { syncSubscription } = await import("./billing");
      await syncSubscription(await stripe().subscriptions.retrieve(subId));
    }
    return "subscription";
  }
  const update = paymentUpdateFromEvent({
    type: event.type,
    paymentStatus: s.payment_status ?? null,
    invoiceId: s.metadata?.invoice_id ?? null,
    companyId: s.metadata?.company_id ?? null,
    amountCents: s.amount_total ?? null,
  });
  if (!update) return "ignored";
  // How they paid (bank or card), for the invoice timeline
  let method: string | null = null;
  const piId = typeof s.payment_intent === "string" ? s.payment_intent : (s.payment_intent?.id ?? null);
  if (piId) {
    try {
      const pi = await stripe().paymentIntents.retrieve(piId, { expand: ["payment_method"] }, event.account ? { stripeAccount: event.account } : undefined);
      method = typeof pi.payment_method === "object" && pi.payment_method ? pi.payment_method.type : null;
    } catch {
      // Not important enough to fail the webhook
    }
  }
  await applyPaymentUpdate(update, method, piId);
  return update.outcome;
}

/** The client is back from Stripe's payment page: confirm with Stripe directly (no webhook needed). */
export async function confirmInvoiceCheckout(sessionId: string, invoiceId: string, stripeAccountId: string | null): Promise<void> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return;
  const s = await retrieveOnAccount(stripeAccountId, (opts) => stripe().checkout.sessions.retrieve(sessionId, { expand: ["payment_intent.payment_method"] }, opts));
  if (s.metadata?.invoice_id !== invoiceId || s.status !== "complete") return;
  const update = paymentUpdateFromEvent({
    type: "checkout.session.completed",
    paymentStatus: s.payment_status ?? null,
    invoiceId: s.metadata.invoice_id,
    companyId: s.metadata.company_id ?? null,
    amountCents: s.amount_total ?? null,
  });
  if (!update) return;
  const pi = typeof s.payment_intent === "object" ? s.payment_intent : null;
  const method = pi && typeof pi.payment_method === "object" && pi.payment_method ? pi.payment_method.type : null;
  await applyPaymentUpdate(update, method, pi?.id ?? (typeof s.payment_intent === "string" ? s.payment_intent : null));
}

/**
 * Bank transfers take a few days. Ask Stripe how the clearing ones are doing and update the invoices.
 * Runs when someone opens Billing or the invoice, and every morning. Pass a company or invoice to limit it.
 */
export async function refreshClearingPayments(filter: { companyId?: string; invoiceId?: string } = {}): Promise<number> {
  const db = createSupabaseAdmin();
  let q = db
    .from("customer_invoices")
    .select("id, company_id, stripe_payment_intent_id, online_payment_method, companies(stripe_account_id)")
    .eq("online_payment_status", "processing")
    .not("stripe_payment_intent_id", "is", null)
    .limit(100);
  if (filter.companyId) q = q.eq("company_id", filter.companyId);
  if (filter.invoiceId) q = q.eq("id", filter.invoiceId);
  const { data } = await q;
  let changed = 0;
  for (const row of data ?? []) {
    try {
      const co = (Array.isArray(row.companies) ? row.companies[0] : row.companies) as { stripe_account_id: string | null } | null;
      const pi = await retrieveOnAccount(co?.stripe_account_id ?? null, (opts) => stripe().paymentIntents.retrieve(row.stripe_payment_intent_id, undefined, opts));
      const base = { invoiceId: row.id, companyId: row.company_id, amountCents: pi.amount_received || pi.amount };
      if (pi.status === "succeeded") await applyPaymentUpdate({ ...base, outcome: "succeeded" }, row.online_payment_method, pi.id);
      else if (pi.status === "requires_payment_method" || pi.status === "canceled") await applyPaymentUpdate({ ...base, outcome: "failed" }, row.online_payment_method, pi.id);
      else continue;
      changed++;
    } catch {
      // Try again next time
    }
  }
  return changed;
}

/**
 * Look something up on the company's own Stripe account (direct charges). Payments made before the switch
 * were platform charges, so if it isn't found there, look on Payvio's account.
 */
async function retrieveOnAccount<T>(stripeAccountId: string | null, get: (opts?: Stripe.RequestOptions) => Promise<T>): Promise<T> {
  if (!stripeAccountId) return get();
  try {
    return await get({ stripeAccount: stripeAccountId });
  } catch (e) {
    if (e instanceof Stripe.errors.StripeInvalidRequestError && e.code === "resource_missing") return get();
    throw e;
  }
}
