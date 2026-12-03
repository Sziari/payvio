"use server";

import { redirect } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { invoiceTotals } from "@/lib/customer-invoices";
import { formatMoney } from "@/lib/money";
import {
  SANDBOX_TEST_ORIGINATOR,
  originatorStatus,
  payerTransferStatus,
  plaidConfigured,
  plaidError,
  plaidIsSandbox,
  sandboxLedgerAvailable,
  sandboxPayerPublicToken,
  sandboxSimulatePayout,
  sandboxSimulateTransfer,
} from "@/lib/integrations/plaid";
import { payInvoiceWithPlaid, refreshPlaidPayments } from "@/lib/payments/plaid-pay";

const canManage = (role: string) => role === "owner" || role === "office_manager";

/** Test mode only: use Plaid Sandbox's approved test business as this company's Plaid originator. */
export async function enableSandboxPlaidPayouts() {
  const { repo, user } = await requireContext();
  if (!canManage(user.role) || !plaidConfigured() || !plaidIsSandbox()) redirect("/settings/connections?plaidpay=not-allowed");
  let status: string;
  try {
    status = await originatorStatus(SANDBOX_TEST_ORIGINATOR);
  } catch (e) {
    console.error("Plaid originator check failed", plaidError(e));
    redirect(`/settings/connections?plaidpay=failed&why=${encodeURIComponent(plaidError(e).slice(0, 200))}`);
  }
  await repo.updateCompany({ plaidOriginatorId: SANDBOX_TEST_ORIGINATOR, plaidOriginatorStatus: status });
  redirect("/settings/connections?plaidpay=on#plaid-pay");
}

export type TestStep = { ok: boolean; text: string };

/**
 * Test mode only: pay one real invoice the way a GC would, with Plaid's fake bank, and push every step through
 * (GC debit posted -> settled -> available in the company's Ledger -> invoice paid -> withdrawal to the company's bank).
 */
export async function runPlaidTestPayment(invoiceId: string): Promise<TestStep[]> {
  const steps: TestStep[] = [];
  const say = (ok: boolean, text: string) => steps.push({ ok, text });
  try {
    const { repo, user } = await requireContext();
    if (!canManage(user.role)) return [{ ok: false, text: "Only the owner or office manager can run this." }];
    if (!plaidConfigured() || !plaidIsSandbox()) return [{ ok: false, text: "Only works while Plaid is in Sandbox (test) mode." }];
    const company = await repo.getCompany();
    const inv = await repo.getCustomerInvoice(String(invoiceId));
    if (!inv) return [{ ok: false, text: "Invoice not found." }];
    const amount = invoiceTotals(inv).amountDueCents;
    say(true, `Invoice ${inv.number} to ${inv.billToName ?? "client"}: ${formatMoney(amount)} due. Company's Plaid originator: ${company.plaidOriginatorId ?? "none"} (${company.plaidOriginatorStatus ?? "not set up"}).`);

    const publicToken = await sandboxPayerPublicToken();
    say(true, "GC signed in to Plaid's test bank (First Platypus Bank).");

    const pay = await payInvoiceWithPlaid(inv, company, { publicToken, accountId: null }, { ipAddress: "127.0.0.1", userAgent: "Payvio Plaid sandbox test" });
    if (!pay.ok) {
      say(false, `Payment not started: ${pay.error}`);
      return steps;
    }
    let t = await payerTransferStatus(pay.transferId);
    say(t.originatorId === company.plaidOriginatorId, `ACH debit created (${pay.transferId}) for ${formatMoney(t.amountCents)}, going to originator ${t.originatorId}. Status: ${t.status}.`);

    await sandboxSimulateTransfer(pay.transferId, "posted");
    await sandboxSimulateTransfer(pay.transferId, "settled");
    t = await payerTransferStatus(pay.transferId);
    say(t.status === "settled", `GC's bank: posted, then settled. Status: ${t.status}.`);

    await sandboxLedgerAvailable(company.plaidOriginatorId!);
    t = await payerTransferStatus(pay.transferId);
    say(t.status === "funds_available", `Hold period skipped (test). Money available in the company's Plaid Ledger. Status: ${t.status}.`);

    await refreshPlaidPayments({ invoiceId: inv.id });
    const db = createSupabaseAdmin();
    const read = async () =>
      (await db.from("customer_invoices").select("status, paid_amount_cents, online_payment_status, online_payment_error, plaid_payout_sweep_id, plaid_payout_status, plaid_payout_error").eq("id", inv.id).single()).data;
    let row = await read();
    say(row?.status === "paid", `Invoice is now: ${row?.status}${row?.paid_amount_cents ? ` (${formatMoney(row.paid_amount_cents)})` : ""}${row?.online_payment_error ? ` - ${row.online_payment_error}` : ""}.`);
    if (!row?.plaid_payout_sweep_id) {
      say(false, `Withdrawal to the company's bank not started${row?.plaid_payout_error ? `: ${row.plaid_payout_error}` : "."}`);
      return steps;
    }
    say(true, `Withdrawal to the company's bank started (${row.plaid_payout_sweep_id}). Status: ${row.plaid_payout_status}.`);

    await sandboxSimulatePayout(row.plaid_payout_sweep_id, "posted");
    await sandboxSimulatePayout(row.plaid_payout_sweep_id, "settled");
    await refreshPlaidPayments({ invoiceId: inv.id });
    row = await read();
    say(row?.plaid_payout_status === "settled", `Withdrawal to the company's bank: ${row?.plaid_payout_status}${row?.plaid_payout_error ? ` - ${row.plaid_payout_error}` : ""}.`);
    return steps;
  } catch (e) {
    say(false, `Stopped: ${plaidError(e)}`);
    return steps;
  }
}
