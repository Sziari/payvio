import { notFound } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { jobSchedule } from "@/lib/schedule-of-values";
import { PageHeader } from "@/components/ui";
import { JobForm } from "../../job-form";

export default async function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo } = await requireContext();
  const [job, clients, invoices] = await Promise.all([repo.getJob(id), repo.listClients(), repo.listCustomerInvoices()]);
  if (!job) notFound();
  const { lines, billed } = jobSchedule(job, invoices);
  return (
    <>
      <PageHeader title="Job details" description="Name, number, address, client, contract and schedule of values." />
      <JobForm job={job} clients={clients} sov={lines.filter((l) => !l.changeOrder)} billed={billed} />
    </>
  );
}
