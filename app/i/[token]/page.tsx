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
import { businessLines } from "@/lib/invoices/customer-pdf";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false } };

// What the client sees when they open the link in the invoice email. No sign-in needed.
export default async function ClientInvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await invoiceByToken(token);
  if (!found) notFound();
  const { invoice: inv, company, job } = found;

  // Count it as "viewed" only when it's not someone from the sender's own company looking
  const ctx = await loadContext();
  const isSender = !!ctx.repo && !!(await ctx.repo.getCustomerInvoice(inv.id));
  if (!isSender && inv.status === "sent") await markInvoiceViewed(token);

  const t = invoiceTotals(inv);
  const status =
    inv.status === "paid" ? "Paid" : inv.status === "void" ? "Void" : inv.dueDate ? `Due ${formatDate(inv.dueDate)}` : "Due on receipt";

  return (
    <div className="min-h-screen bg-bg px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-card sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              {company.logoPath && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl(company.id, company.logoPath)!} alt={company.name} className="mb-3 max-h-14 max-w-[200px] object-contain" />
              )}
              <p className="text-lg font-bold">{company.name}</p>
              {businessLines(company).map((l) => (
                <p key={l} className="text-sm text-muted">{l}</p>
              ))}
            </div>
            <div className="text-right">
              <p className="text-sm text-muted">Invoice {invoiceLabel(inv.number)}</p>
              <p className="text-sm text-muted">Issued {formatDate(inv.issueDate)}</p>
            </div>
          </div>

          <div className="mt-8 rounded-xl bg-surface-2 p-5">
            <p className="text-sm text-muted">{inv.status === "paid" ? "Amount paid" : "Amount due"}</p>
            <p className="tabular mt-1 text-4xl font-bold tracking-tight">{formatMoney(t.amountDueCents)}</p>
            <p className="mt-1 font-medium">{status}</p>
          </div>

          <div className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Bill to</p>
              <p className="mt-1 font-medium">{inv.billToName}</p>
              {inv.billToAddress && <p className="whitespace-pre-line text-muted">{inv.billToAddress}</p>}
              {inv.poNumber && <p className="text-muted">PO {inv.poNumber}</p>}
            </div>
            {job && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Job</p>
                <p className="mt-1 font-medium">{job.name}</p>
                <p className="text-muted">{[job.address, job.city].filter(Boolean).join(", ")}</p>
              </div>
            )}
          </div>

          <table className="mt-6 w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted">
                <th className="py-2 font-semibold">Description</th>
                <th className="py-2 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {inv.lineItems.map((l, i) => (
                <tr key={i} className="border-b border-border/70">
                  <td className="py-2.5">
                    {l.description}
                    {l.quantity !== 1 && <span className="block text-xs text-muted">{l.quantity} × {formatMoney(l.unitPriceCents)}</span>}
                  </td>
                  <td className="tabular py-2.5 text-right">{formatMoney(l.amountCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="tabular ml-auto mt-4 max-w-xs space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd>{formatMoney(t.subtotalCents)}</dd></div>
            {t.taxCents !== 0 && <div className="flex justify-between"><dt className="text-muted">Tax</dt><dd>{formatMoney(t.taxCents)}</dd></div>}
            {t.retentionCents !== 0 && (
              <div className="flex justify-between"><dt className="text-muted">Less retention ({inv.retentionPercent}%)</dt><dd>-{formatMoney(t.retentionCents)}</dd></div>
            )}
            <div className="flex justify-between border-t border-border pt-2 text-base font-bold"><dt>Amount due</dt><dd>{formatMoney(t.amountDueCents)}</dd></div>
          </dl>
          {inv.notes && <p className="mt-6 whitespace-pre-line rounded-xl bg-surface-2 p-4 text-sm">{inv.notes}</p>}

          <a href={`/api/i/${token}/pdf`} className={buttonVariants({ size: "lg", className: "mt-8 w-full" })}>
            <Download /> Download PDF
          </a>
        </div>
        <p className="mt-6 text-center text-xs text-muted">Sent with {brand.name}</p>
      </div>
    </div>
  );
}
