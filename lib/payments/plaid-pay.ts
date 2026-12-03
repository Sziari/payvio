import "server-only";
import { paymentsConfig } from "@/config/payments";
import { isDemo } from "@/lib/env";
import { invoiceLabel, invoiceTotals, type CustomerInvoice } from "@/lib/customer-invoices";
import { todayISO } from "@/lib/dates";
import {
  authorizePayerDebit,
  createPayerDebit,
  payerTransferStatus,
  payoutStatus,
  plaidConfigured,
  plaidIsSandbox,
  withdrawToCompanyBank,
} from "@/lib/integrations/plaid";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { plaidPayoutOutcome, plaidPayoutReady, plaidTransferOutcome } from "./online";
import type { Company } from "@/lib/types";

// "Pay by bank with Plaid" from the client's invoice link.
// GC's bank --(ACH debit)--> company's own Plaid Ledger --(withdrawal)--> company's bank.
// The money never goes into Payvio's account, and Payvio never sees bank account numbers.

/** Show the Plaid button only when the money has somewhere to go (the company's own Plaid originator). */
export function canPayWithPlaid(inv: CustomerInvoice, company: Company): boolean {
  return (
    !isDemo &&
    paymentsConfig.payByBankWithPlaid &&
    plaidConfigured() &&
    plaidIsSandbox() && // live payments also need each company's own Plaid keys (not built yet)
    plaidPayoutReady(company) &&
    inv.status === "sent" &&
    inv.onlinePaymentStatus !== "processing" &&
    invoiceTotals(inv).amountDueCents >= 50
  );
}

const now = () => new Date().toISOString();

/** The GC finished Plaid on the invoice page: approve the debit with Plaid, then start it. */
export async function payInvoiceWithPlaid(
  inv: CustomerInvoice,
  company: Company,
  link: { publicToken: string; accountId: string | null },
  device: { ipAddress: string; userAgent: string },
): Promise<{ ok: true; transferId: string } | { ok: false; error: string }> {
  if (!canPayWithPlaid(inv, company)) return { ok: false, error: "Paying by bank isn't available for this invoice right now." };
  const amountCents = invoiceTotals(inv).amountDueCents;

  const start = await authorizePayerDebit({
    publicToken: link.publicToken,
    accountId: link.accountId,
    originatorId: company.plaidOriginatorId!,
    amountCents,
    payerName: inv.billToName || "Customer",
    payerEmail: inv.billToEmail,
    ...device,
  });
  if (!start.ok) return start;

  // Claim the invoice first so a double click can never start two payments
  const db = createSupabaseAdmin();
  const { data: claimed } = await db
    .from("customer_invoices")
    .update({ online_payment_status: "processing", online_payment_method: "us_bank_account", online_payment_at: now(), online_payment_error: null, updated_at: now() })
    .eq("id", inv.id)
    .eq("company_id", company.id)
    .eq("status", "sent")
    .or("online_payment_status.is.null,online_payment_status.neq.processing")
    .select("id");
  if (!claimed?.length) return { ok: false, error: "A payment for this invoice is already on its way." };

  try {
    const transferId = await createPayerDebit(start, `Inv ${invoiceLabel(inv.number)}`, { invoice_id: inv.id, company_id: company.id });
    await db
      .from("customer_invoices")
      .update({ plaid_transfer_id: transferId, plaid_payout_sweep_id: null, plaid_payout_status: null, plaid_payout_error: null, updated_at: now() })
      .eq("id", inv.id)
      .eq("company_id", company.id);
    return { ok: true, transferId };
  } catch (e) {
    console.error("Plaid transfer failed", e instanceof Error ? e.message : e);
    await db
      .from("customer_invoices")
      .update({ online_payment_status: "failed", online_payment_error: "The bank transfer couldn't be started.", updated_at: now() })
      .eq("id", inv.id)
      .eq("company_id", company.id);
    return { ok: false, error: "The bank transfer couldn't be started. Nothing was taken from your account. Please try again." };
  }
}

/** Withdraw one paid invoice's money from the company's Plaid Ledger to its bank (only once per invoice). */
async function startPayout(invoiceId: string, companyId: string, originatorId: string, amountCents: number) {
  const db = createSupabaseAdmin();
  try {
    const { sweepId, status } = await withdrawToCompanyBank(originatorId, amountCents, `payout-${invoiceId}`, paymentsConfig.plaidPayoutNetwork);
    await db
      .from("customer_invoices")
      .update({ plaid_payout_sweep_id: sweepId, plaid_payout_status: status, plaid_payout_error: null, updated_at: now() })
      .eq("id", invoiceId)
      .eq("company_id", companyId);
  } catch (e) {
    // Leave it for the next check (same idempotency key, so a retry can't send it twice)
    const msg = (e as { response?: { data?: { error_message?: string } } })?.response?.data?.error_message ?? (e instanceof Error ? e.message : "Withdrawal failed");
    await db.from("customer_invoices").update({ plaid_payout_error: msg, updated_at: now() }).eq("id", invoiceId).eq("company_id", companyId);
  }
}

/**
 * Bank transfers take a few days. Ask Plaid how the GC payments and the payouts are doing, and update invoices:
 * - money available in the company's Ledger -> invoice paid, then withdraw it to the company's bank
 * - GC's bank failed or returned it -> invoice back to unpaid, with the reason
 * Runs when the invoice link or Billing is opened, and every morning. Safe to run any number of times.
 */
export async function refreshPlaidPayments(filter: { companyId?: string; invoiceId?: string } = {}): Promise<number> {
  if (isDemo || !plaidConfigured()) return 0;
  const db = createSupabaseAdmin();
  let q = db
    .from("customer_invoices")
    .select("id, company_id, status, online_payment_status, online_payment_at, plaid_transfer_id, plaid_payout_sweep_id, plaid_payout_status")
    .not("plaid_transfer_id", "is", null)
    .in("online_payment_status", ["processing", "succeeded"])
    // Paid ones are watched for 60 days (bank returns, payout to the company's bank)
    .or(`online_payment_status.eq.processing,online_payment_at.gte.${new Date(Date.now() - 60 * 86400_000).toISOString()}`)
    .limit(200);
  if (filter.companyId) q = q.eq("company_id", filter.companyId);
  if (filter.invoiceId) q = q.eq("id", filter.invoiceId);
  const { data } = await q;
  let changed = 0;
  for (const row of data ?? []) {
    try {
      const t = await payerTransferStatus(row.plaid_transfer_id);
      const outcome = plaidTransferOutcome(t.status);
      if (row.online_payment_status === "processing") {
        if (outcome === "succeeded" && row.status !== "void") {
          await db
            .from("customer_invoices")
            .update({ status: "paid", paid_at: todayISO(), paid_amount_cents: t.amountCents, paid_method: "online", online_payment_status: "succeeded", online_payment_at: now(), online_payment_error: null, updated_at: now() })
            .eq("id", row.id)
            .eq("company_id", row.company_id);
          await db.from("expected_payments").update({ received: true }).eq("customer_invoice_id", row.id).eq("company_id", row.company_id);
          changed++;
          if (t.originatorId) await startPayout(row.id, row.company_id, t.originatorId, t.amountCents);
        } else if (outcome === "failed") {
          await db
            .from("customer_invoices")
            .update({ online_payment_status: "failed", online_payment_error: t.failure ?? "The bank transfer didn't go through.", updated_at: now() })
            .eq("id", row.id)
            .eq("company_id", row.company_id);
          changed++;
        }
        continue;
      }

      // Already paid. A GC's bank can still send an ACH back (a "return") for a while after the money arrives.
      if (outcome === "failed") {
        await db
          .from("customer_invoices")
          .update({
            status: "sent",
            paid_at: null,
            paid_amount_cents: null,
            paid_method: null,
            online_payment_status: "failed",
            online_payment_error: t.failure ?? "The client's bank sent the payment back.",
            updated_at: now(),
          })
          .eq("id", row.id)
          .eq("company_id", row.company_id);
        await db.from("expected_payments").update({ received: false }).eq("customer_invoice_id", row.id).eq("company_id", row.company_id);
        changed++;
        continue;
      }

      // Paid: make sure the money is on its way to (or in) the company's bank
      if (!row.plaid_payout_sweep_id) {
        if (t.originatorId) await startPayout(row.id, row.company_id, t.originatorId, t.amountCents);
      } else if (plaidPayoutOutcome(row.plaid_payout_status ?? "pending") === "moving") {
        const p = await payoutStatus(row.plaid_payout_sweep_id);
        if (p.status !== row.plaid_payout_status) {
          await db
            .from("customer_invoices")
            .update({ plaid_payout_status: p.status, plaid_payout_error: p.failure, updated_at: now() })
            .eq("id", row.id)
            .eq("company_id", row.company_id);
          changed++;
        }
      }
    } catch (e) {
      console.error("Plaid payment check failed", row.id, e instanceof Error ? e.message : e);
    }
  }
  return changed;
}
