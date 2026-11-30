import { NextResponse } from "next/server";
import { isDemo, setupStatus } from "@/lib/env";
import { createSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Uptime/health check. Says whether each piece works; never shows any key or customer data.
export async function GET() {
  const setup = setupStatus();
  let serverKey: "ok" | "missing" | "failed" = "missing";
  if (!isDemo && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const { error } = await createSupabaseAdmin().from("companies").select("id", { head: true, count: "exact" });
      serverKey = error ? "failed" : "ok";
    } catch {
      serverKey = "failed";
    }
  }
  const body = {
    ok: !isDemo && serverKey === "ok",
    database: isDemo ? "demo" : "configured",
    serverKey,
    aiReading: setup.anthropic,
    bank: setup.plaid ? setup.plaidEnv : false,
    quickbooks: setup.quickbooks ? setup.quickbooksEnv : false,
    tokenEncryption: !!process.env.TOKEN_ENCRYPTION_KEY,
  };
  return NextResponse.json(body, { status: body.ok ? 200 : 503 });
}
