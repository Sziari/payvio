import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, Upload } from "lucide-react";
import { requireContext } from "@/lib/data/context";
import { isCosted } from "@/lib/calc";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { Badge, Card, EmptyState, PageHeader, Table, Td, Th, buttonVariants } from "@/components/ui";
import { StatusBadge } from "@/components/ui/status-badge";

// Supplier bills (accounts payable) tagged to this job: money going out.
export default async function JobBillsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo } = await requireContext();
  const [job, invoices] = await Promise.all([repo.getJob(id), repo.listInvoices()]);
  if (!job) notFound();
  const jobInvoices = invoices
    .filter((i) => i.jobId === job.id)
    .sort((a, b) => (b.invoiceDate ?? "").localeCompare(a.invoiceDate ?? ""));

  return (
    <>
      <PageHeader
        title="Supplier bills"
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone="danger">Money out</Badge> Invoices your suppliers sent you for this job, with the original file.
          </span>
        }
        actions={
          <Link href="/inbox" className={buttonVariants({ variant: "outline" })}>
            <Upload /> Upload in AP Inbox
          </Link>
        }
      />
      <Card className="overflow-hidden">
        
        {jobInvoices.length === 0 ? (
          <EmptyState title="No supplier bills yet">Upload invoices in the AP Inbox and pick this job.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Supplier</Th>
                <Th>Invoice #</Th>
                <Th className="hidden sm:table-cell">Cost type</Th>
                <Th>Status</Th>
                <Th className="text-right">Total</Th>
                <Th>File</Th>
              </tr>
            </thead>
            <tbody>
              {jobInvoices.map((inv) => (
                <tr key={inv.id} className={isCosted(inv) ? "" : "text-muted"}>
                  <Td className="whitespace-nowrap">{formatDate(inv.invoiceDate)}</Td>
                  <Td>
                    <Link href={`/inbox/${inv.id}`} className="hover:underline">
                      {inv.vendorName ?? "Unknown"}
                    </Link>
                    {inv.isFinanceCharge && (
                      <Badge tone="danger" className="ml-2">
                        Finance charge
                      </Badge>
                    )}
                    {inv.isCreditMemo && (
                      <Badge tone="success" className="ml-2">
                        Credit
                      </Badge>
                    )}
                  </Td>
                  <Td>{inv.invoiceNumber ?? "-"}</Td>
                  <Td className="hidden sm:table-cell">{inv.costType ?? "-"}</Td>
                  <Td>
                    <StatusBadge status={inv.status} />
                  </Td>
                  <Td className="tabular text-right">{formatMoney(inv.totalCents)}</Td>
                  <Td>
                    {inv.filePath ? (
                      <a href={`/api/invoices/${inv.id}/file`} target="_blank" className="inline-flex items-center gap-1 hover:underline">
                        <FileText className="size-4" /> View
                      </a>
                    ) : (
                      <span className="text-xs text-muted">Sample</span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
