import { notFound, redirect } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { changeOrderLabel } from "@/lib/change-orders";
import { centsToInput } from "@/lib/money";
import { ChangeOrderEditor } from "../../co-editor";

export default async function EditChangeOrderPage({ params }: { params: Promise<{ id: string; coId: string }> }) {
  const { id, coId } = await params;
  const { repo, user } = await requireContext();
  const co = await repo.getChangeOrder(coId);
  if (!co || co.jobId !== id) notFound();
  if (co.status !== "draft" && co.status !== "declined") redirect(`/jobs/${id}/change-orders/${coId}`);
  return (
    <ChangeOrderEditor
      jobId={id}
      coId={co.id}
      numberLabel={changeOrderLabel(co.number)}
      canApprove={user.role === "owner" || user.role === "office_manager"}
      initial={{
        title: co.title,
        description: co.description ?? "",
        daysAdded: co.daysAdded === null ? "" : String(co.daysAdded),
        lines: co.lineItems.map((l) => ({
          description: l.description,
          unitCost: centsToInput(l.unitCostCents),
          quantity: String(l.quantity),
          unit: l.unit ?? "ea",
          markup: String(l.markupPercent),
        })),
        sov: co.sovLines.map((s) => ({ description: s.description, amount: centsToInput(s.amountCents) })),
      }}
    />
  );
}
