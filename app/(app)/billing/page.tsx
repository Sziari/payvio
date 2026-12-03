import Link from "next/link";
import { ChevronDown, Plus } from "lucide-react";
import { requireContext } from "@/lib/data/context";
import { addDays, formatDate, todayISO } from "@/lib/dates";
import { invoiceLabel, invoiceTotals } from "@/lib/customer-invoices";
import { paymentMethodLabel } from "@/config/payments";
import { refreshClearingPayments, stripeConfigured } from "@/lib/payments/stripe";
import { refreshPlaidPayments } from "@/lib/payments/plaid-pay";
import { matchDeposits } from "@/lib/payment-match";
import { PaymentFound } from "@/components/billing/payment-found";
import { formatMoney } from "@/lib/money";
import { Badge, Card, EmptyState, PageHeader, Table, Td, Th, buttonVariants } from "@/components/ui";
import { CustomerInvoiceTable } from "@/components/billing/invoice-table";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "open", label: "Waiting to be paid" },
  { key: "draft", label: "Drafts" },
  { key: "paid", label: "Paid" },
  { key: "payments", label: "Payments" },
  { key: "all", label: "All" },
] as const;

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: tabParam } = await searchParams;
  const tab = TABS.find((t) => t.key === tabParam) ?? TABS[0];
  const { repo } = await requireContext();
  // Bank transfers still clearing: ask Stripe for news before showing the list
  if (repo.mode !== "demo" && stripeConfigured()) {
    try {
      await refreshClearingPayments({ companyId: repo.companyId });
    } catch {
      // Show what we know
    }
  }
  if (repo.mode !== "demo") await refreshPlaidPayments({ companyId: repo.companyId }).catch(() => 0);
  const [invoices, jobs, txns] = await Promise.all([repo.listCustomerInvoices(), repo.listJobs(), repo.listBankTransactions(300)]);
  const jobNames = new Map(jobs.map((j) => [j.id, j.name]));
  const today = todayISO();
  const due = (i: (typeof invoices)[number]) => invoiceTotals(i).amountDueCents;

  const open = invoices.filter((i) => i.status === "sent");
  const overdue = open.filter((i) => i.dueDate && i.dueDate < today);
  const paid30 = invoices.filter((i) => i.status === "paid" && i.paidAt && i.paidAt >= addDays(today, -30));
  const retention = invoices
    .filter((i) => i.status === "sent" || i.status === "paid")
    .reduce((s, i) => s + invoiceTotals(i).retentionCents, 0);

  // Every payment: received (online or recorded by hand), online bank transfers still clearing, and failed attempts
  const payments = invoices
    .filter((i) => i.status === "paid" || (i.status === "sent" && i.onlinePaymentStatus))
    .map((i) => ({
      inv: i,
      date: i.status === "paid" ? (i.paidAt ?? "") : (i.onlinePaymentAt ?? "").slice(0, 10),
      amount: i.status === "paid" ? (i.paidAmountCents ?? due(i)) : due(i),
      how: i.onlinePaymentStatus ? `Online, ${paymentMethodLabel(i.onlinePaymentMethod)}` : i.paidMethod === "bank_match" ? "Matched to bank deposit" : "Recorded by hand",
      state: i.status === "paid" ? "Received" : i.onlinePaymentStatus === "failed" ? "Failed" : "Clearing",
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const clearing = payments.filter((p) => p.state === "Clearing");
  // Deposits in the bank feed that look like client payments
  const usedTxns = new Set(invoices.map((i) => i.paidBankTxnId).filter((x): x is string => !!x));
  const found = matchDeposits(invoices, txns, usedTxns);
  const byInvoice = new Map(invoices.map((i) => [i.id, i]));

  const rows = invoices.filter((i) =>
    tab.key === "all" ? true : tab.key === "open" ? i.status === "sent" : i.status === tab.key,
  );

  const stats = [
    { label: "Waiting to be paid", value: formatMoney(open.reduce((s, i) => s + due(i), 0)), sub: `${open.length} invoice${open.length === 1 ? "" : "s"}` },
    { label: "Overdue", value: formatMoney(overdue.reduce((s, i) => s + due(i), 0)), sub: `${overdue.length} invoice${overdue.length === 1 ? "" : "s"}`, danger: overdue.length > 0 },
    { label: "Paid, last 30 days", value: formatMoney(paid30.reduce((s, i) => s + (i.paidAmountCents ?? due(i)), 0)) },
    clearing.length
      ? { label: "Online payments clearing", value: formatMoney(clearing.reduce((t, p) => t + p.amount, 0)), sub: "Bank transfers, ~4 business days" }
      : { label: "Retention held by clients", value: formatMoney(retention) },
  ];
  const activeJobs = jobs.filter((j) => !j.archived);

  return (
    <>
      <PageHeader
        title="Billing"
        description="Invoices you've sent to GCs and clients, and what's still owed to you."
        actions={
          activeJobs.length > 0 ? (
            <details className="relative">
              <summary className={cn(buttonVariants(), "cursor-pointer list-none")}>
                <Plus /> New invoice <ChevronDown />
              </summary>
              <div className="absolute right-0 z-30 mt-2 max-h-80 w-72 overflow-auto rounded-xl border border-border bg-surface p-1.5 shadow-lg">
                <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Which job?</p>
                {activeJobs.map((j) => (
                  <Link key={j.id} href={`/jobs/${j.id}/invoices/new`} className="block rounded-lg px-3 py-2 text-sm hover:bg-surface-2">
                    {j.name}
                    {j.customer && <span className="block text-xs text-muted">{j.customer}</span>}
                  </Link>
                ))}
              </div>
            </details>
          ) : null
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-5">
            <p className="text-sm text-muted">{s.label}</p>
            <p className={cn("tabular mt-1 text-xl font-bold tracking-tight", s.danger && "text-danger")}>{s.value}</p>
            {s.sub && <p className="mt-0.5 text-xs text-muted">{s.sub}</p>}
          </Card>
        ))}
      </div>
      {found.length > 0 && (
        <div className="mb-6 space-y-2">
          {found.map((m) => {
            const inv = byInvoice.get(m.invoiceId)!;
            return (
              <PaymentFound
                key={m.invoiceId}
                invoiceId={m.invoiceId}
                txnId={m.txn.id}
                date={m.txn.date}
                name={m.txn.name}
                amountCents={m.amountCents}
                label={`Invoice ${invoiceLabel(inv.number)} to ${inv.billToName} looks paid`}
              />
            );
          })}
        </div>
      )}
      <div className="mb-3 flex gap-1 overflow-x-auto">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/billing?tab=${t.key}`}
            className={cn(
              "whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-medium text-muted hover:bg-surface-2",
              t.key === tab.key && "bg-surface text-text shadow-card ring-1 ring-border",
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>
      <Card className="overflow-hidden">
        {tab.key === "payments" ? (
          payments.length === 0 ? (
            <EmptyState title="No payments yet">Payments appear here when a client pays online, or when you record a payment on an invoice.</EmptyState>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Client</Th>
                  <Th>Invoice</Th>
                  <Th className="hidden md:table-cell">Job</Th>
                  <Th className="hidden sm:table-cell">How</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Amount</Th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.inv.id} className="hover:bg-surface-2/50">
                    <Td className="whitespace-nowrap">{formatDate(p.date)}</Td>
                    <Td>{p.inv.billToName}</Td>
                    <Td>
                      <Link href={`/jobs/${p.inv.jobId}/invoices/${p.inv.id}`} className="font-semibold hover:underline">
                        {invoiceLabel(p.inv.number)}
                      </Link>
                    </Td>
                    <Td className="hidden md:table-cell">{p.inv.jobId ? jobNames.get(p.inv.jobId) : "-"}</Td>
                    <Td className="hidden sm:table-cell">{p.how}</Td>
                    <Td>
                      <Badge tone={p.state === "Received" ? "success" : p.state === "Failed" ? "danger" : "primary"}>{p.state}</Badge>
                    </Td>
                    <Td className="tabular text-right font-semibold">{formatMoney(p.amount)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : rows.length === 0 ? (
          <EmptyState title={invoices.length === 0 ? "No invoices yet" : "Nothing here"}>
            {invoices.length === 0 && "Open a job and choose Invoices → New invoice, or use the New invoice button above."}
          </EmptyState>
        ) : (
          <CustomerInvoiceTable invoices={rows} jobNames={jobNames} />
        )}
      </Card>
    </>
  );
}
