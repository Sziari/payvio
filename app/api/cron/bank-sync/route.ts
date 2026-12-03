import { NextResponse } from "next/server";
import { isDemo } from "@/lib/env";
import { plaidConfigured, syncPlaidConnection } from "@/lib/integrations/plaid";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { refreshClearingPayments, stripeConfigured } from "@/lib/payments/stripe";
import { refreshPlaidPayments } from "@/lib/payments/plaid-pay";

export const maxDuration = 300;

// Runs every morning (vercel.json) to refresh every company's bank balances and clearing online payments.
// Vercel sends "Authorization: Bearer <CRON_SECRET>".
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Online bank-transfer payments still clearing (no webhook needed)
  const stripeUpdated = !isDemo && stripeConfigured() ? await refreshClearingPayments().catch(() => 0) : 0;
  // "Pay by bank with Plaid": clearing GC payments, and payouts to each company's bank
  const plaidUpdated = await refreshPlaidPayments().catch(() => 0);
  const paymentsUpdated = stripeUpdated + plaidUpdated;
  if (isDemo || !plaidConfigured()) return NextResponse.json({ ok: true, skipped: true, paymentsUpdated });

  const db = createSupabaseAdmin();
  const { data } = await db.from("connections").select("id, company_id").eq("provider", "plaid").neq("status", "needs_reauth");
  let synced = 0;
  let failed = 0;
  for (const c of data ?? []) {
    try {
      await syncPlaidConnection(c.company_id, c.id);
      synced++;
    } catch {
      failed++; // error is saved on the connection and shown in Settings
    }
  }
  return NextResponse.json({ ok: true, synced, failed, paymentsUpdated });
}
