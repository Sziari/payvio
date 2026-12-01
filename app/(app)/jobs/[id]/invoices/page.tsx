import Link from "next/link";
import { Plus } from "lucide-react";
import { requireContext } from "@/lib/data/context";
import { invoiceTotals } from "@/lib/customer-invoices";
import { formatMoney } from "@/lib/money";
import { Badge, Card, EmptyState, PageHeader, buttonVariants } from "@/components/ui";
import { CustomerInvoiceTable } from "@/components/billing/invoice-table";

export default async function JobInvoicesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo } = await requireContext();
  const [job, all] = await Promise.all([repo.getJob(id), repo.listCustomerInvoices()]);
  const invoices = all.filter((i) => i.jobId === id);
  const live = invoices.filter((i) => i.status === "sent" || i.status === "paid");
  const billed = live.reduce((s, i) => s + invoiceTotals(i).totalCents, 0);
  const retention = live.reduce((s, i) => s + invoiceTotals(i).retentionCents, 0);
  const outstanding = invoices.filter((i) => i.status === "sent").reduce((s, i) => s + invoiceTotals(i).amountDueCents, 0);
  const contract = job?.contractCents ?? 0;

  const stats = [
    { label: "Billed to date", value: formatMoney(billed), sub: contract ? `${Math.round((billed / contract) * 100)}% of contract` : undefined },
    { label: "Waiting to be paid", value: formatMoney(outstanding) },
    { label: "Retention held", value: formatMoney(retention) },
    { label: "Left to bill", value: contract ? formatMoney(Math.max(contract - billed, 0)) : "-" },
  ];

  return (
    <>
      <PageHeader
        title="Customer invoices"
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone="success">Money in</Badge> Invoices you send {job?.customer || "the client"} for this job.
          </span>
        }
        actions={
          <Link href={`/jobs/${id}/invoices/new`} className={buttonVariants()}>
            <Plus /> New invoice
          </Link>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-5">
            <p className="text-sm text-muted">{s.label}</p>
            <p className="tabular mt-1 text-xl font-bold tracking-tight">{s.value}</p>
            {s.sub && <p className="mt-0.5 text-xs text-muted">{s.sub}</p>}
          </Card>
        ))}
      </div>
      <Card className="overflow-hidden">
        {invoices.length === 0 ? (
          <EmptyState title="No invoices yet">
            Create your first invoice for this job. It goes into your cash forecast as soon as it&apos;s sent.
          </EmptyState>
        ) : (
          <CustomerInvoiceTable invoices={invoices} />
        )}
      </Card>
    </>
  );
}
