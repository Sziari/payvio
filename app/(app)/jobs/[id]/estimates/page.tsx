import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { requireContext } from "@/lib/data/context";
import { estimateLabel, estimateStatus } from "@/lib/estimates";
import { formatDate, todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { Badge, Card, EmptyState, PageHeader, Table, Td, Th, buttonVariants } from "@/components/ui";

export default async function EstimatesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo } = await requireContext();
  const [job, all] = await Promise.all([repo.getJob(id), repo.listEstimates()]);
  if (!job) notFound();
  const list = all.filter((e) => e.jobId === id);
  const today = todayISO();
  return (
    <>
      <PageHeader
        title="Estimates"
        description="Price the work and send it to the client to accept. An accepted estimate can become the job's schedule of values."
        actions={
          <Link href={`/jobs/${id}/estimates/new`} className={buttonVariants()}>
            <Plus /> New estimate
          </Link>
        }
      />
      <Card className="overflow-hidden">
        {list.length === 0 ? (
          <EmptyState title="No estimates yet">Create an estimate with line items, markup and a payment schedule, then send it to the client.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Number</Th>
                <Th>Name</Th>
                <Th>Status</Th>
                <Th className="hidden sm:table-cell">Date</Th>
                <Th className="text-right">Total</Th>
              </tr>
            </thead>
            <tbody>
              {list.map((e) => {
                const s = estimateStatus(e, today);
                const href = `/jobs/${id}/estimates/${e.id}`;
                return (
                  <tr key={e.id} className="hover:bg-surface-2/50">
                    <Td className="font-semibold"><Link href={href} className="hover:underline">{estimateLabel(e.number)}</Link></Td>
                    <Td><Link href={href} className="hover:underline">{e.name}</Link></Td>
                    <Td><Badge tone={s.tone}>{s.label}</Badge></Td>
                    <Td className="hidden whitespace-nowrap sm:table-cell">{formatDate((e.acceptedAt ?? e.sentAt ?? e.createdAt).slice(0, 10))}</Td>
                    <Td className="tabular text-right font-semibold">{formatMoney(e.amountCents)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
