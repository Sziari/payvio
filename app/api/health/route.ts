import { NextResponse } from "next/server";
import { isDemo, setupStatus } from "@/lib/env";
import { createSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Uptime/health check. Says whether each piece works; never shows any key or customer data.
export async function GET() {
  const setup = setupStatus();
  let serverKey: "ok" | "missing" | "failed" = "missing";
  let serverKeyProblem: string | null = null;
  if (!isDemo && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const { error, status } = await createSupabaseAdmin().from("companies").select("id", { head: true, count: "exact" });
      serverKey = error ? "failed" : "ok";
      if (error) serverKeyProblem = status === 401 || status === 403 ? "key rejected (wrong key?)" : `database error ${status}`;
    } catch (e) {
      serverKey = "failed";
      serverKeyProblem = e instanceof TypeError ? "key has characters that can't be sent (extra text pasted?)" : "request failed";
    }
  }
  // Is Payvio's Stripe key accepted? (Says ok/failed only; never shows the key or any account data.)
  let stripeKey: "ok" | "failed" | false = false;
  if (setup.stripe) {
    try {
      const { stripe } = await import("@/lib/payments/stripe");
      await stripe().balance.retrieve();
      stripeKey = "ok";
    } catch {
      stripeKey = "failed";
    }
  }
  const body = {
    ok: !isDemo && serverKey === "ok",
    database: isDemo ? "demo" : "configured",
    serverKey,
    serverKeyProblem,
    aiReading: setup.anthropic,
    bank: setup.plaid ? setup.plaidEnv : false,
    quickbooks: setup.quickbooks ? setup.quickbooksEnv : false,
    onlinePayments: setup.stripe ? setup.stripeMode : false,
    stripeKey,
    paymentWebhook: setup.stripeWebhook,
    tokenEncryption: !!process.env.TOKEN_ENCRYPTION_KEY,
  };
  return NextResponse.json(body, { status: body.ok ? 200 : 503 });
}
