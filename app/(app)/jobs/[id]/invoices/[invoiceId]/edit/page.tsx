import { notFound, redirect } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { centsToInput } from "@/lib/money";
import { invoiceLabel } from "@/lib/customer-invoices";
import { PageHeader } from "@/components/ui";
import { InvoiceEditor } from "../../invoice-editor";

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string; invoiceId: string }> }) {
  const { id, invoiceId } = await params;
  const { repo } = await requireContext();
  const inv = await repo.getCustomerInvoice(invoiceId);
  if (!inv || inv.jobId !== id) notFound();
  if (inv.status !== "draft") redirect(`/jobs/${id}/invoices/${invoiceId}`);
  return (
    <>
      <PageHeader title={`Edit invoice ${invoiceLabel(inv.number)}`} />
      <InvoiceEditor
        jobId={id}
        invoiceId={inv.id}
        numberLabel={invoiceLabel(inv.number)}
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
          lines: inv.lineItems.map((l) => ({
            description: l.description,
            quantity: String(l.quantity),
            unitPrice: centsToInput(l.unitPriceCents),
          })),
        }}
      />
    </>
  );
}
