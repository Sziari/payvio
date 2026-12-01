"use server";

import { redirect } from "next/navigation";
import { invoiceByToken } from "@/lib/data/public-invoice";
import { checkoutForInvoice, stripeConfigured } from "@/lib/payments/stripe";

/** "Pay now" on the client's invoice page: opens Stripe's secure payment page. No sign-in; the token is the key. */
export async function payInvoiceOnline(token: string) {
  const found = await invoiceByToken(String(token));
  if (!found || !stripeConfigured()) redirect(`/i/${token}?pay=unavailable`);
  const { invoice, company, job } = found;
  if (invoice.status !== "sent" || invoice.onlinePaymentStatus === "processing") redirect(`/i/${token}`);
  let url: string;
  try {
    url = await checkoutForInvoice(invoice, company, job, company.id);
  } catch (e) {
    console.error("Checkout failed", e instanceof Error ? e.message : e);
    redirect(`/i/${token}?pay=failed`);
  }
  redirect(url);
}
