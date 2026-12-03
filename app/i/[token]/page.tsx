import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { brand } from "@/config/brand";
import { invoiceByToken, markInvoiceViewed } from "@/lib/data/public-invoice";
import { loadContext } from "@/lib/data/context";
import { invoiceLabel, invoiceTotals } from "@/lib/customer-invoices";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { buttonVariants } from "@/components/ui";
import { logoUrl } from "@/lib/company-logo";
import { InvoiceDocument } from "@/components/billing/invoice-document";
import { confirmInvoiceCheckout, refreshClearingPayments, stripeConfigured } from "@/lib/payments/stripe";
import { canPayWithPlaid, refreshPlaidPayments } from "@/lib/payments/plaid-pay";
import { plaidIsSandbox } from "@/lib/integrations/plaid";
import { PayChoice } from "./pay-choice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false } };

// What the client sees when they open the link in the invoice email. No sign-in needed.
export default async function ClientInvoicePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ paid?: string; pay?: string; session_id?: string }> }) {
  const { token } = await params;
  const { paid, pay, session_id } = await searchParams;
  let found = await invoiceByToken(token);
  if (!found) notFound();
  // Back from Stripe, or a bank transfer still clearing: check with Stripe, then show the latest
  if (stripeConfigured() && (session_id || found.invoice.onlinePaymentStatus === "processing")) {
    try {
      if (session_id) await confirmInvoiceCheckout(session_id, found.invoice.id);
      else await refreshClearingPayments({ invoiceId: found.invoice.id });
      found = (await invoiceByToken(token)) ?? found;
    } catch (e) {
      console.error("Payment check failed", e instanceof Error ? e.message : e);
    }
  }
  // A "Pay by bank with Plaid" payment still clearing: check with Plaid, then show the latest
  if (found.invoice.onlinePaymentStatus === "processing" || found.invoice.onlinePaymentStatus === "succeeded") {
    try {
      if (await refreshPlaidPayments({ invoiceId: found.invoice.id })) found = (await invoiceByToken(token)) ?? found;
    } catch (e) {
      console.error("Plaid payment check failed", e instanceof Error ? e.message : e);
    }
  }
  const { invoice: inv, company, job, previous } = found;

  // Count it as "viewed" only when it's not someone from the sender's own company looking
  const ctx = await loadContext();
  const isSender = !!ctx.repo && !!(await ctx.repo.getCustomerInvoice(inv.id));
  if (!isSender && inv.status === "sent") await markInvoiceViewed(token);

  const t = invoiceTotals(inv);
  // "Pay now" only when the company has finished Stripe setup and there's something to pay
  const canPayOnline =
    stripeConfigured() && !!company.stripeChargesEnabled && inv.status === "sent" && inv.onlinePaymentStatus !== "processing" && t.amountDueCents >= 50;
  const status =
    inv.status === "paid" ? "Paid - thank you" : inv.status === "void" ? "This invoice was voided" : inv.dueDate ? `Due ${formatDate(inv.dueDate)}` : "Due on receipt";

  return (
    <div className="min-h-screen bg-bg px-3 py-6 sm:px-4 sm:py-10">
      <div className="mx-auto max-w-5xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card sm:p-5">
          <div>
            <p className="text-sm text-muted">
              {company.name} · Invoice {invoiceLabel(inv.number)}
            </p>
            <p className="tabular text-2xl font-bold tracking-tight">
              {inv.status === "paid" ? formatMoney(inv.paidAmountCents ?? t.amountDueCents) : formatMoney(t.amountDueCents)}
              <span className="ml-2 text-base font-medium text-muted">{status}</span>
            </p>
          </div>
          <a href={`/api/i/${token}/pdf`} className={buttonVariants({ size: "lg", variant: "outline" })}>
            <Download /> Download PDF
          </a>
        </div>
        {inv.status === "sent" && inv.onlinePaymentStatus !== "processing" && (
          <div className="mb-4 rounded-2xl border border-border bg-surface p-5 shadow-card">
            <PayChoice
              token={token}
              canPayOnline={canPayOnline}
              plaid={
                canPayWithPlaid(inv, company) ? { companyName: company.name, amountLabel: formatMoney(t.amountDueCents), testMode: plaidIsSandbox() } : null
              }
              dueDate={inv.dueDate}
              planned={inv.clientPayDate ? { date: inv.clientPayDate, reference: inv.clientPayReference ?? null } : null}
            />
          </div>
        )}
        {(paid || inv.onlinePaymentStatus) && inv.status !== "void" && (
          <div
            className={`mb-4 rounded-2xl border p-4 text-sm ${
              inv.status === "paid" ? "border-success/40 bg-success/10" : inv.onlinePaymentStatus === "failed" ? "border-danger/40 bg-danger/10" : "border-accent/40 bg-accent/10"
            }`}
          >
            {inv.status === "paid"
              ? "Payment received. Thank you!"
              : inv.onlinePaymentStatus === "failed"
                ? "Your last online payment didn't go through. You can try again with Pay now, or contact us."
                : paid || inv.onlinePaymentStatus === "processing"
                  ? "Thank you! Your bank transfer is on its way. Bank payments take about 4 business days to clear; this page updates when it does."
                  : null}
          </div>
        )}
        {pay && (
          <div className="mb-4 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm">
            Online payment isn&apos;t available right now. Please use the payment details on the invoice, or contact {company.name}.
          </div>
        )}
        <div className="overflow-hidden rounded-2xl border border-border shadow-card">
          <InvoiceDocument inv={inv} company={company} job={job} previous={previous} logoSrc={logoUrl(company.id, company.logoPath)} />
        </div>
        <p className="mt-6 text-center text-xs text-muted">Sent with {brand.name}</p>
      </div>
    </div>
  );
}
