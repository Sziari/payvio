import { requireContext } from "@/lib/data/context";
import { PageHeader } from "@/components/ui";
import { JobForm } from "../job-form";

export default async function NewJobPage() {
  const { repo } = await requireContext();
  const clients = await repo.listClients();
  return (
    <>
      <PageHeader title="Add a job" description="Name the job, pick the client, and add the contract amount." />
      <JobForm clients={clients} sov={[]} billed={{}} />
    </>
  );
}
