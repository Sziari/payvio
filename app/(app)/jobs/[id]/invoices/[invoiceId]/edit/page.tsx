import { notFound, redirect } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { centsToInput } from "@/lib/money";
import { billedByLine, earlierInvoices, invoiceLabel, scheduledValue } from "@/lib/customer-invoices";
import { PageHeader } from "@/components/ui";
import { InvoiceEditor } from "../../invoice-editor";

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string; invoiceId: string }> }) {
  const { id, invoiceId } = await params;
  const { repo } = await requireContext();
  const all = await repo.listCustomerInvoices();
  const inv = all.find((i) => i.id === invoiceId);
  if (!inv || inv.jobId !== id) notFound();
  if (inv.status !== "draft") redirect(`/jobs/${id}/invoices/${invoiceId}`);
  return (
    <>
      <PageHeader title={`Edit invoice ${invoiceLabel(inv.number)}`} />
      <InvoiceEditor
        jobId={id}
        invoiceId={inv.id}
        numberLabel={invoiceLabel(inv.number)}
        previous={billedByLine(earlierInvoices(inv, all))}
        initial={{
          billToName: inv.billToName ?? "",
          billToEmail: inv.billToEmail ?? "",
          billToAddress: inv.billToAddress ?? "",
          issueDate: inv.issueDate,
          dueDate: inv.dueDate ?? "",
          poNumber: inv.poNumber ?? "",
          tax: inv.taxCents ? centsToInput(inv.taxCents) : "",
          retentionPercent: inv.retentionPercent ? String(inv.retentionPercent) : "",
          notes: inv.notes ?? "",
          // Older lines have no key; they keep matching earlier invoices by description
          lines: inv.lineItems.map((l) => ({
            key: l.key ?? "",
            description: l.description,
            scheduledValue: centsToInput(scheduledValue(l)),
            amount: l.amountCents ? centsToInput(l.amountCents) : "",
            retention: l.retentionPercent === null || l.retentionPercent === undefined ? "" : String(l.retentionPercent),
          })),
        }}
      />
    </>
  );
}
