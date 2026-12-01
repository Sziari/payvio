import { notFound } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { addDays, todayISO } from "@/lib/dates";
import { billedByLine, earlierInvoices, invoiceLabel } from "@/lib/customer-invoices";
import { startingLines } from "@/lib/schedule-of-values";
import { centsToInput } from "@/lib/money";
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
  // Progress billing: start from this job's latest schedule of values, with nothing billed this period yet
  const previous = billedByLine(earlierInvoices({ id: "", jobId: id, number: nextNumber }, all));
  const latest = all.filter((i) => i.jobId === id && i.status !== "void").sort((a, b) => b.number - a.number)[0];
  const start = startingLines(job.scheduleOfValues ?? [], latest?.lineItems ?? null);
  const lines = start.length
    ? start.map((l) => ({ key: l.key, description: l.description, scheduledValue: centsToInput(l.scheduledValueCents), amount: "", retention: l.retentionPercent === null || l.retentionPercent === undefined ? "" : String(l.retentionPercent) }))
    : [{ key: crypto.randomUUID().slice(0, 18), description: "", scheduledValue: "", amount: "", retention: "" }];

  return (
    <>
      <PageHeader title="New invoice" description="Fill in the work you're billing for. You'll review it before it's sent." />
      <InvoiceEditor
        jobId={id}
        invoiceId={null}
        numberLabel={invoiceLabel(nextNumber)}
        previous={previous}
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
          lines,
        }}
      />
    </>
  );
}
