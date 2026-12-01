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

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false } };

// What the client sees when they open the link in the invoice email. No sign-in needed.
export default async function ClientInvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await invoiceByToken(token);
  if (!found) notFound();
  const { invoice: inv, company, job, previous } = found;

  // Count it as "viewed" only when it's not someone from the sender's own company looking
  const ctx = await loadContext();
  const isSender = !!ctx.repo && !!(await ctx.repo.getCustomerInvoice(inv.id));
  if (!isSender && inv.status === "sent") await markInvoiceViewed(token);

  const t = invoiceTotals(inv);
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
          <a href={`/api/i/${token}/pdf`} className={buttonVariants({ size: "lg" })}>
            <Download /> Download PDF
          </a>
        </div>
        <div className="overflow-hidden rounded-2xl border border-border shadow-card">
          <InvoiceDocument inv={inv} company={company} job={job} previous={previous} logoSrc={logoUrl(company.id, company.logoPath)} />
        </div>
        <p className="mt-6 text-center text-xs text-muted">Sent with {brand.name}</p>
      </div>
    </div>
  );
}
