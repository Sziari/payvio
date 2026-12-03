// Online payment rules that don't need Stripe itself. Pure, unit-tested.
import { paymentsConfig } from "@/config/payments";

/** Which ways the client may pay: always bank transfer; card too for smaller amounts. */
export function allowedMethods(amountCents: number): ("us_bank_account" | "card")[] {
  return paymentsConfig.acceptCards && amountCents <= paymentsConfig.cardMaxCents ? ["us_bank_account", "card"] : ["us_bank_account"];
}

export function platformFeeCents(amountCents: number): number {
  return Math.round((amountCents * paymentsConfig.platformFeePercent) / 100);
}

export type CheckoutEvent = {
  type: string;
  paymentStatus: string | null; // "paid", "unpaid" (bank transfer still clearing), "no_payment_required"
  invoiceId: string | null;
  companyId: string | null;
  amountCents: number | null;
};

export type PaymentUpdate = { invoiceId: string; companyId: string; outcome: "processing" | "succeeded" | "failed"; amountCents: number };

/** What a Stripe Checkout event means for the invoice (or null to ignore it). */
export function paymentUpdateFromEvent(e: CheckoutEvent): PaymentUpdate | null {
  if (!e.invoiceId || !e.companyId) return null;
  const base = { invoiceId: e.invoiceId, companyId: e.companyId, amountCents: e.amountCents ?? 0 };
  if (e.type === "checkout.session.completed") return { ...base, outcome: e.paymentStatus === "paid" ? "succeeded" : "processing" };
  if (e.type === "checkout.session.async_payment_succeeded") return { ...base, outcome: "succeeded" };
  if (e.type === "checkout.session.async_payment_failed") return { ...base, outcome: "failed" };
  return null;
}

/**
 * What a Plaid Transfer status means for the GC's payment. The invoice counts as paid only once the money
 * is available in the company's Plaid Ledger (funds_available); before that it's still clearing.
 */
export function plaidTransferOutcome(status: string): "processing" | "succeeded" | "failed" | null {
  if (status === "funds_available") return "succeeded";
  if (status === "pending" || status === "posted" || status === "settled") return "processing";
  if (status === "failed" || status === "cancelled" || status === "returned") return "failed";
  return null;
}

/** Withdrawal from the company's Plaid Ledger to its bank: done, still moving, or needs attention. */
export function plaidPayoutOutcome(status: string): "sent" | "moving" | "failed" {
  if (status === "settled" || status === "funds_available") return "sent";
  if (status === "failed" || status === "returned") return "failed";
  return "moving";
}

/** Plaid can collect for a company once Plaid's business check for it is approved. */
export function plaidPayoutReady(c: { plaidOriginatorId?: string | null; plaidOriginatorStatus?: string | null }): boolean {
  return !!c.plaidOriginatorId && c.plaidOriginatorStatus === "approved";
}
