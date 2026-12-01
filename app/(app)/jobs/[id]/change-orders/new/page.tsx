import { notFound } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { changeOrderLabel } from "@/lib/change-orders";
import { ChangeOrderEditor } from "../co-editor";

export default async function NewChangeOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo, user } = await requireContext();
  const [job, all] = await Promise.all([repo.getJob(id), repo.listChangeOrders()]);
  if (!job) notFound();
  const next = all.reduce((m, c) => Math.max(m, c.number), 0) + 1;
  return (
    <ChangeOrderEditor
      jobId={id}
      coId={null}
      numberLabel={changeOrderLabel(next)}
      canApprove={user.role === "owner" || user.role === "office_manager"}
      initial={{ title: "", description: "", daysAdded: "", lines: [], sov: [] }}
    />
  );
}
