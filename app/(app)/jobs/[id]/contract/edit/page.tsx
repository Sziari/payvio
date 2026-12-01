import { notFound } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { jobSchedule } from "@/lib/schedule-of-values";
import { PageHeader } from "@/components/ui";
import { SovForm } from "./sov-form";

export default async function EditSovPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo } = await requireContext();
  const [job, invoices] = await Promise.all([repo.getJob(id), repo.listCustomerInvoices()]);
  if (!job) notFound();
  const { lines, billed } = jobSchedule(job, invoices);
  return (
    <>
      <PageHeader
        title="Edit schedule of values"
        description="One line per piece of work you bill for. Change orders are added on the Change orders page."
      />
      <SovForm jobId={id} lines={lines.filter((l) => !l.changeOrder)} billed={billed} />
    </>
  );
}
