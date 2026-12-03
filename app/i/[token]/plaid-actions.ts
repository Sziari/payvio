"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { invoiceByToken } from "@/lib/data/public-invoice";
import { createPayerLinkToken, plaidError } from "@/lib/integrations/plaid";
import { canPayWithPlaid, payInvoiceWithPlaid } from "@/lib/payments/plaid-pay";

// "Pay by bank with Plaid" on the client's invoice link. No sign-in; the long random token is the key.

export async function startPlaidPayment(token: string): Promise<{ ok: true; linkToken: string } | { ok: false; error: string }> {
  const found = await invoiceByToken(String(token));
  if (!found || !canPayWithPlaid(found.invoice, found.company)) return { ok: false, error: "Paying by bank isn't available for this invoice right now." };
  try {
    return { ok: true, linkToken: await createPayerLinkToken(found.invoice.id) };
  } catch (e) {
    console.error("Plaid link token failed", e instanceof Error ? e.message : e);
    return { ok: false, error: `Couldn't open the bank sign-in: ${plaidError(e)}` };
  }
}

export async function finishPlaidPayment(token: string, publicToken: string, accountId: string | null): Promise<{ ok: true } | { ok: false; error: string }> {
  if (typeof publicToken !== "string" || !publicToken.startsWith("public-")) return { ok: false, error: "The bank sign-in didn't finish. Please try again." };
  const found = await invoiceByToken(String(token));
  if (!found) return { ok: false, error: "This invoice link isn't valid." };
  const h = await headers();
  const ipAddress = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "0.0.0.0";
  const userAgent = (h.get("user-agent") ?? "unknown").slice(0, 500);
  const r = await payInvoiceWithPlaid(found.invoice, found.company, { publicToken, accountId: typeof accountId === "string" ? accountId : null }, { ipAddress, userAgent });
  revalidatePath(`/i/${token}`);
  return r.ok ? { ok: true } : r;
}
