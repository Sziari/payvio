import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, Download, Pencil } from "lucide-react";
import { costTypes } from "@/config/workflows";
import { requireContext } from "@/lib/data/context";
import { costByAllMonths, costByVendor, jobCostSummary } from "@/lib/calc";
import { invoiceTotals } from "@/lib/customer-invoices";
import { formatMoney } from "@/lib/money";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Table, Td, Th, buttonVariants } from "@/components/ui";
import { BudgetBar } from "@/components/budget-bar";
import { MonthlyBarChart } from "@/components/charts";
import { ArchiveButton } from "./archive-button";

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo } = await requireContext();
  const [job, invoices, customerInvoices] = await Promise.all([repo.getJob(id), repo.listInvoices(), repo.listCustomerInvoices()]);
  if (!job) notFound();

  const summary = jobCostSummary(job, invoices);
  const jobInvoices = invoices
    .filter((i) => i.jobId === job.id)
    .sort((a, b) => (b.invoiceDate ?? "").localeCompare(a.invoiceDate ?? ""));
  const vendors = costByVendor(invoices, job.id);
  const months = costByAllMonths(invoices, job.id);
  const remaining = job.contractCents - summary.totalCents;
  const billedCents = customerInvoices
    .filter((i) => i.jobId === job.id && (i.status === "sent" || i.status === "paid"))
    .reduce((t, i) => t + invoiceTotals(i).totalCents, 0);

  const tiles = [
    { label: "Contract", value: formatMoney(job.contractCents) },
    { label: "Cost to date", value: formatMoney(summary.totalCents) },
    { label: "Budget", value: summary.budgetCents ? formatMoney(summary.budgetCents) : "Not set" },
    { label: "Contract left after costs", value: formatMoney(remaining), danger: remaining < 0 },
  ];

  return (
    <>
      <PageHeader
        title="Overview"
        description="Cost to date against the budget and contract."
        actions={
          <>
            <a href={`/api/jobs/${job.id}/export?format=csv`} className={buttonVariants({ variant: "outline" })}>
              <Download /> CSV
            </a>
            <a href={`/api/jobs/${job.id}/export?format=xlsx`} className={buttonVariants({ variant: "outline" })}>
              <Download /> Excel
            </a>
            <Link href={`/jobs/${job.id}/edit`} className={buttonVariants({ variant: "outline" })}>
              <Pencil /> Edit
            </Link>
            <ArchiveButton id={job.id} archived={job.archived} />
          </>
        }
      />
      {job.archived && <Badge className="mb-4">Archived</Badge>}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label} className="p-4">
            <p className="text-xs text-muted">{t.label}</p>
            <p className={`tabular mt-1 text-xl font-semibold sm:text-2xl ${t.danger ? "text-danger" : ""}`}>{t.value}</p>
          </Card>
        ))}
      </div>

      <div className="mb-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Cost by type vs budget" />
          <Table>
            <thead>
              <tr>
                <Th>Cost type</Th>
                <Th className="text-right">Spent</Th>
                <Th className="min-w-40">Budget</Th>
              </tr>
            </thead>
            <tbody>
              {costTypes
                .filter((t) => summary.byType[t] !== 0 || job.budgets[t])
                .map((t) => (
                  <tr key={t}>
                    <Td>
                      {t}
                      {t === "Finance charge" && summary.byType[t] > 0 && (
                        <Badge tone="danger" className="ml-2">
                          Late fees
                        </Badge>
                      )}
                    </Td>
                    <Td className="tabular text-right">{formatMoney(summary.byType[t])}</Td>
                    <Td>
                      <BudgetBar spent={summary.byType[t]} budget={job.budgets[t] ?? 0} />
                    </Td>
                  </tr>
                ))}
            </tbody>
          </Table>
          {(summary.financeChargeCents !== 0 || summary.creditCents !== 0) && (
            <div className="flex flex-wrap gap-2 p-4 text-sm">
              {summary.financeChargeCents !== 0 && (
                <Badge tone="danger">Finance charges: {formatMoney(summary.financeChargeCents)}</Badge>
              )}
              {summary.creditCents !== 0 && <Badge tone="success">Credits: {formatMoney(summary.creditCents)}</Badge>}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Cost by supplier" />
          {vendors.length === 0 ? (
            <EmptyState title="No costs yet" />
          ) : (
            <Table>
              <tbody>
                {vendors.map((v) => (
                  <tr key={v.vendor}>
                    <Td>{v.vendor}</Td>
                    <Td className="tabular text-right">{formatMoney(v.cents)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>

      <Card className="mb-6">
        <CardHeader title="Cost by month" />
        <div className="p-4">
          {months.length === 0 ? <EmptyState title="No costs yet" /> : <MonthlyBarChart data={months} />}
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link href={`/jobs/${job.id}/bills`} className="block">
          <Card className="p-5 transition hover:bg-surface-2">
            <p className="flex items-center gap-1.5 text-sm text-muted"><ArrowUpRight className="size-4 text-danger" /> Supplier bills (money out)</p>
            <p className="tabular mt-1 text-xl font-bold tracking-tight">{formatMoney(summary.totalCents)}</p>
            <p className="mt-0.5 text-xs text-muted">{jobInvoices.length} bill{jobInvoices.length === 1 ? "" : "s"} from suppliers. View all &rarr;</p>
          </Card>
        </Link>
        <Link href={`/jobs/${job.id}/invoices`} className="block">
          <Card className="p-5 transition hover:bg-surface-2">
            <p className="flex items-center gap-1.5 text-sm text-muted"><ArrowDownLeft className="size-4 text-success" /> Customer invoices (money in)</p>
            <p className="tabular mt-1 text-xl font-bold tracking-tight">{formatMoney(billedCents)}</p>
            <p className="mt-0.5 text-xs text-muted">Billed to {job.customer || "the client"} so far. View all &rarr;</p>
          </Card>
        </Link>
      </div>
    </>
  );
}
