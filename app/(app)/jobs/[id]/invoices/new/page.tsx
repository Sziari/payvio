import { notFound } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { addDays, todayISO } from "@/lib/dates";
import { invoiceLabel } from "@/lib/customer-invoices";
import { PageHeader } from "@/components/ui";
import { InvoiceEditor } from "../invoice-editor";

export default async function NewInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo } = await requireContext();
  const [job, all, company, clients] = await Promise.all([repo.getJob(id), repo.listCustomerInvoices(), repo.getCompany(), repo.listClients()]);
  if (!job) notFound();
  // Reuse what was on this job's (or this client's) last invoice
  const last =
    all.find((i) => i.jobId === id) ?? all.find((i) => job.customer && i.billToName?.toLowerCase() === job.customer.toLowerCase());
  const client = clients.find((c) => c.id === job.clientId);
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
          billToName: last?.billToName ?? client?.name ?? job.customer ?? "",
          billToEmail: last?.billToEmail ?? client?.email ?? "",
          billToAddress: last?.billToAddress ?? client?.address ?? "",
          issueDate: today,
          dueDate: addDays(today, company.defaultPaymentTermsDays ?? 30),
          poNumber: last?.poNumber ?? "",
          tax: "",
          retentionPercent: last
            ? String(last.retentionPercent || "")
            : company.defaultRetentionPercent
              ? String(company.defaultRetentionPercent)
              : "",
          notes: last?.notes ?? company.defaultInvoiceMemo ?? "",
          lines: [{ description: "", quantity: "1", unitPrice: "" }],
        }}
      />
    </>
  );
}
