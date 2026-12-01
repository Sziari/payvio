import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { requireContext } from "@/lib/data/context";
import { changeOrderLabel, changeOrderStatus } from "@/lib/change-orders";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { Badge, Card, EmptyState, PageHeader, Table, Td, Th, buttonVariants } from "@/components/ui";

export default async function ChangeOrdersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo } = await requireContext();
  const [job, all] = await Promise.all([repo.getJob(id), repo.listChangeOrders()]);
  if (!job) notFound();
  const cos = all.filter((c) => c.jobId === id);
  const sum = (s: string) => cos.filter((c) => c.status === s).reduce((t, c) => t + c.amountCents, 0);
  const stats = [
    { label: "Approved", value: formatMoney(sum("approved")) },
    { label: "Waiting for approval", value: formatMoney(sum("sent")) },
    { label: "Drafts", value: String(cos.filter((c) => c.status === "draft").length) },
  ];

  return (
    <>
      <PageHeader
        title="Client change orders"
        description="Extra work priced and sent to the client. Approved change orders are added to the prime contract."
        actions={
          <Link href={`/jobs/${id}/change-orders/new`} className={buttonVariants()}>
            <Plus /> New change order
          </Link>
        }
      />
      <div className="mb-6 grid grid-cols-3 gap-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-5">
            <p className="text-sm text-muted">{s.label}</p>
            <p className="tabular mt-1 text-xl font-bold tracking-tight">{s.value}</p>
          </Card>
        ))}
      </div>
      <Card className="overflow-hidden">
        {cos.length === 0 ? (
          <EmptyState title="No change orders yet">
            When the client asks for extra work, price it here and send it for approval before you start.
          </EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Number</Th>
                <Th>Title</Th>
                <Th>Status</Th>
                <Th className="hidden sm:table-cell">Date</Th>
                <Th className="text-right">Amount</Th>
              </tr>
            </thead>
            <tbody>
              {cos.map((c) => {
                const s = changeOrderStatus(c);
                return (
                  <tr key={c.id} className="hover:bg-surface-2/50">
                    <Td className="font-semibold">
                      <Link href={`/jobs/${id}/change-orders/${c.id}`} className="hover:underline">
                        {changeOrderLabel(c.number)}
                      </Link>
                    </Td>
                    <Td>
                      <Link href={`/jobs/${id}/change-orders/${c.id}`} className="hover:underline">
                        {c.title}
                      </Link>
                    </Td>
                    <Td>
                      <Badge tone={s.tone}>{s.label}</Badge>
                    </Td>
                    <Td className="hidden whitespace-nowrap sm:table-cell">{formatDate((c.approvedAt ?? c.sentAt ?? c.createdAt).slice(0, 10))}</Td>
                    <Td className="tabular text-right font-semibold">{formatMoney(c.amountCents)}</Td>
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
