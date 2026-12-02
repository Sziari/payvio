import { notFound } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { appUrl } from "@/lib/env";
import { emailSendingConfigured } from "@/lib/email/send";
import { billedByLine, earlierInvoices, invoiceLabel, invoiceTimeline, invoiceTotals, retentionLabel } from "@/lib/customer-invoices";
import { logoUrl } from "@/lib/company-logo";
import { InvoiceDocument } from "@/components/billing/invoice-document";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { Card } from "@/components/ui";
import { CustomerInvoiceBadge } from "@/components/billing/invoice-badge";
import { cn } from "@/lib/utils";
import { InvoiceActions } from "./invoice-actions";
import { matchDeposits } from "@/lib/payment-match";
import { PaymentFound } from "@/components/billing/payment-found";

function when(at: string | null) {
  if (!at) return null;
  if (at.length <= 10) return formatDate(at);
  return new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" });
}

export default async function CustomerInvoicePage({ params }: { params: Promise<{ id: string; invoiceId: string }> }) {
  const { id, invoiceId } = await params;
  const { repo, user } = await requireContext();
  const [all, job, company, txns, clients] = await Promise.all([repo.listCustomerInvoices(), repo.getJob(id), repo.getCompany(), repo.listBankTransactions(300), repo.listClients()]);
  const inv = all.find((i) => i.id === invoiceId);
  if (!inv || inv.jobId !== id || !job) notFound();
  const previous = billedByLine(earlierInvoices(inv, all));
  const client = clients.find((c) => c.id === job.clientId);
  const portal = client?.paymentPortalName ? { name: client.paymentPortalName, url: client.paymentPortalUrl ?? null, notes: client.billingNotes ?? null } : null;
  // A deposit in the bank feed that looks like this invoice's payment
  const used = new Set(all.map((i) => i.paidBankTxnId).filter((x): x is string => !!x));
  const found = inv.status === "sent" ? matchDeposits(all, txns, used).find((m) => m.invoiceId === inv.id) : undefined;

  const t = invoiceTotals(inv);
  const timeline = invoiceTimeline(inv);
  const label = invoiceLabel(inv.number);
  const pdfUrl = `/api/customer-invoices/${inv.id}/pdf`;

  const stats = [
    { k: "Number", v: label },
    { k: "Billed this period", v: formatMoney(t.totalCents) },
    ...(t.retentionCents ? [{ k: `Retention${retentionLabel(inv)}`, v: formatMoney(t.retentionCents) }] : []),
    { k: inv.status === "paid" ? "Paid on" : "Due", v: inv.status === "paid" ? formatDate(inv.paidAt) : inv.dueDate ? formatDate(inv.dueDate) : "On receipt" },
  ];

  return (
    <>
      {/* Header: number + client, status, actions */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-[1.6rem] font-bold tracking-tight">
            {label} · {inv.billToName ?? "Client"}
          </h2>
          <CustomerInvoiceBadge invoice={inv} />
        </div>
        <InvoiceActions
          id={inv.id}
          jobId={id}
          status={inv.status}
          billToEmail={inv.billToEmail}
          amountDueCents={t.amountDueCents}
          publicLink={`${appUrl()}/i/${inv.publicToken}`}
          emailReady={emailSendingConfigured()}
          canManage={user.role === "owner" || user.role === "office_manager"}
          companyName={company.name}
          numberLabel={label}
          clientPortal={portal}
        />
      </div>

      {found && (
        <div className="mb-4">
          <PaymentFound invoiceId={inv.id} txnId={found.txn.id} date={found.txn.date} name={found.txn.name} amountCents={found.amountCents} />
        </div>
      )}

      {/* Summary + timeline + preview */}
      <Card className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-6 border-b border-border/70 p-6">
          <div>
            <p className="text-[15px] text-muted">{inv.status === "paid" ? "Amount paid" : "Amount due"}</p>
            <p className="tabular mt-1 text-[2rem] font-bold leading-none tracking-tight">
              {formatMoney(inv.status === "paid" ? (inv.paidAmountCents ?? t.amountDueCents) : t.amountDueCents)}
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-10 gap-y-3">
            {stats.map((s) => (
              <div key={s.k}>
                <dt className="text-sm text-muted">{s.k}</dt>
                <dd className="tabular mt-1 font-semibold">{s.v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="grid gap-6 p-6 md:grid-cols-[1fr_200px]">
          <ol className="relative">
            {timeline.map((step, i) => (
              <li key={step.key} className="relative pb-6 pl-7 last:pb-0">
                {i < timeline.length - 1 && (
                  <span className={cn("absolute left-[5px] top-3 h-full w-0.5", step.done && timeline[i + 1].done ? "bg-text" : "bg-border")} />
                )}
                <span className={cn("absolute left-0 top-1.5 size-3 rounded-full border-2", step.done ? "border-text bg-text" : "border-border bg-surface")} />
                <p className={cn("text-[15px]", step.done ? "font-semibold" : "text-muted")}>{step.label}</p>
                {step.done && (step.at || step.detail) && (
                  <p className="text-xs text-muted">{[step.detail, when(step.at)].filter(Boolean).join(" · ")}</p>
                )}
              </li>
            ))}
          </ol>
          <div className="rounded-xl border border-border bg-surface-2/50 p-2">
            <div className="h-56 overflow-hidden rounded-lg bg-white">
              <iframe src={`${pdfUrl}#toolbar=0&navpanes=0&view=FitH`} title={`Invoice ${label} preview`} className="pointer-events-none h-[150%] w-[150%] origin-top-left scale-[0.667]" />
            </div>
            <a href={`${pdfUrl}?download=1`} className="mt-2 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-medium hover:bg-surface-2">
              Download PDF
            </a>
          </div>
        </div>
      </Card>

      {/* The invoice as the client sees it */}
      <Card className="overflow-hidden">
        <InvoiceDocument inv={inv} company={company} job={job} previous={previous} logoSrc={logoUrl(company.id, company.logoPath)} />
      </Card>
    </>
  );
}
