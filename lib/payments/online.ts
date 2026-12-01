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
