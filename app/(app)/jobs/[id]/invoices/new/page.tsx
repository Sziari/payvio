import { notFound } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { addDays, todayISO } from "@/lib/dates";
import { invoiceLabel } from "@/lib/customer-invoices";
import { PageHeader } from "@/components/ui";
import { InvoiceEditor } from "../invoice-editor";

export default async function NewInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo } = await requireContext();
  const [job, all] = await Promise.all([repo.getJob(id), repo.listCustomerInvoices()]);
  if (!job) notFound();
  // Reuse what was on this job's (or this client's) last invoice
  const last =
    all.find((i) => i.jobId === id) ?? all.find((i) => job.customer && i.billToName?.toLowerCase() === job.customer.toLowerCase());
  const today = todayISO();
  const nextNumber = all.reduce((m, i) => Math.max(m, i.number), 0) + 1;

  return (
    <>
      <PageHeader title="New invoice" description="Fill in the work you're billing for. You'll review it before it's sent." />
      <InvoiceEditor
        jobId={id}
        invoiceId={null}
        numberLabel={invoiceLabel(nextNumber)}
        initial={{
          billToName: last?.billToName ?? job.customer ?? "",
          billToEmail: last?.billToEmail ?? "",
          billToAddress: last?.billToAddress ?? "",
          issueDate: today,
          dueDate: addDays(today, 30),
          poNumber: last?.poNumber ?? "",
          tax: "",
          retentionPercent: last ? String(last.retentionPercent || "") : "",
          notes: last?.notes ?? "",
          lines: [{ description: "", quantity: "1", unitPrice: "" }],
        }}
      />
    </>
  );
}
