import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { requireContext } from "@/lib/data/context";
import { contractSplit, jobSchedule, sovTotal } from "@/lib/schedule-of-values";
import { contractStatus } from "@/lib/contract-status";
import { invoiceTotals } from "@/lib/customer-invoices";
import { todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { Card, CardHeader, EmptyState, PageHeader, Table, Td, Th, buttonVariants } from "@/components/ui";

// The job's prime contract: projected income, where the money stands, and the schedule of values.
// Paid / processing / unpaid come straight from this job's invoices, so they change as soon as an invoice does.
export default async function PrimeContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo } = await requireContext();
  const [job, invoices, changeOrders] = await Promise.all([repo.getJob(id), repo.listCustomerInvoices(), repo.listChangeOrders()]);
  if (!job) notFound();
  const { lines, billed } = jobSchedule(job, invoices);
  const total = lines.length ? sovTotal(lines) : job.contractCents;
  const status = contractStatus(total, invoices.filter((i) => i.jobId === id), todayISO());
  const split = contractSplit(lines);
  const pendingCents = changeOrders.filter((c) => c.jobId === id && c.status === "sent").reduce((t, c) => t + c.amountCents, 0);
  const retentionHeld = invoices
    .filter((i) => i.jobId === id && (i.status === "sent" || i.status === "paid"))
    .reduce((t, i) => t + invoiceTotals(i).retentionCents, 0);
  const completed = lines.reduce((t, l) => t + (billed[l.key] ?? 0), 0);

  const parts = [
    { label: "Paid", cents: status.paidCents, color: "bg-success" },
    { label: "Processing", cents: status.processingCents, color: "bg-accent" },
    { label: "Unpaid", cents: status.unpaidCents, color: "bg-danger" },
    { label: "Balance to finish", cents: Math.max(status.balanceCents, 0), color: "bg-border" },
  ];
  const edit = (
    <Link href={`/jobs/${id}/contract/edit`} className={buttonVariants({ variant: "outline" })}>
      <Pencil /> Edit
    </Link>
  );

  return (
    <>
      <PageHeader title="Prime contract" description="Your contract with the client, and where the money stands." />

      <Card className="mb-6 p-6">
        <p className="text-[15px] text-muted">Projected income</p>
        <p className="tabular mt-1 text-[2rem] font-bold leading-none tracking-tight">{formatMoney(total)}</p>
        <div className="mt-5 flex h-2.5 overflow-hidden rounded-full bg-surface-2" role="img" aria-label="Contract paid, processing, unpaid and balance to finish">
          {total > 0 && parts.map((p) => <span key={p.label} className={p.color} style={{ width: `${(Math.max(p.cents, 0) / total) * 100}%` }} />)}
        </div>
        <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
          {parts.map((p) => (
            <div key={p.label}>
              <dt className="flex items-center gap-1.5 text-sm text-muted">
                <span className={`size-2.5 rounded-sm ${p.color}`} /> {p.label}
              </dt>
              <dd className="tabular mt-0.5 font-semibold">{formatMoney(p.cents)}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="mb-6 overflow-hidden">
        <CardHeader title="Schedule of values" action={lines.length ? edit : undefined} />
        {lines.length === 0 ? (
          <EmptyState title="No schedule of values yet">
            <p>Break the contract into the lines you bill against. Every invoice for this job starts from them.</p>
            <Link href={`/jobs/${id}/contract/edit`} className={buttonVariants({ className: "mt-4" })}>
              <Plus /> Add line items
            </Link>
          </EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Description</Th>
                <Th className="text-right">Scheduled value</Th>
                <Th className="text-right">Retention</Th>
                <Th className="text-right">Work completed</Th>
                <Th className="text-right">Balance to finish</Th>
              </tr>
            </thead>
            <tbody>
              {[false, true].map((co) => {
                const group = lines.filter((l) => !!l.changeOrder === co);
                if (!group.length) return null;
                return [
                  co && (
                    <tr key="co-head">
                      <Td colSpan={5} className="bg-surface-2/60 text-[11px] font-semibold uppercase tracking-wider text-muted">
                        Approved change orders
                      </Td>
                    </tr>
                  ),
                  ...group.map((l) => (
                    <tr key={l.key}>
                      <Td className="font-semibold">{l.description}</Td>
                      <Td className="tabular text-right">{formatMoney(l.scheduledValueCents)}</Td>
                      <Td className="tabular text-right text-muted">{l.retentionPercent === null || l.retentionPercent === undefined ? "Invoice %" : `${l.retentionPercent}%`}</Td>
                      <Td className="tabular text-right">{formatMoney(billed[l.key] ?? 0)}</Td>
                      <Td className="tabular text-right">{formatMoney(l.scheduledValueCents - (billed[l.key] ?? 0))}</Td>
                    </tr>
                  )),
                ];
              })}
              <tr className="font-bold">
                <Td>Totals</Td>
                <Td className="tabular text-right">{formatMoney(total)}</Td>
                <Td />
                <Td className="tabular text-right">{formatMoney(completed)}</Td>
                <Td className="tabular text-right">{formatMoney(total - completed)}</Td>
              </tr>
            </tbody>
          </Table>
        )}
      </Card>

      <Card className="p-6">
        <h2 className="text-[15px] font-semibold">Totals</h2>
        <dl className="mt-4 flex flex-wrap gap-x-12 gap-y-4">
          <div>
            <dt className="text-sm text-muted">Original contract value</dt>
            <dd className="tabular mt-0.5 text-lg font-semibold">{formatMoney(lines.length ? split.originalCents : total)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Approved change orders</dt>
            <dd className="tabular mt-0.5 text-lg font-semibold">{formatMoney(split.changeOrdersCents)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Retention held</dt>
            <dd className="tabular mt-0.5 text-lg font-semibold">{formatMoney(retentionHeld)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Waiting for approval</dt>
            <dd className="tabular mt-0.5 text-lg font-semibold">{formatMoney(pendingCents)}</dd>
          </div>
          <div className="self-end">
            <Link href={`/jobs/${id}/change-orders`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Change orders
            </Link>
          </div>
        </dl>
      </Card>
    </>
  );
}
