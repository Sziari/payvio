import { requireContext } from "@/lib/data/context";
import { ClientList } from "./client-list";

export const dynamic = "force-dynamic";

export default async function ClientsSettingsPage() {
  const { repo } = await requireContext();
  const [clients, jobs] = await Promise.all([repo.listClients(), repo.listJobs()]);
  const jobCount: Record<string, number> = {};
  for (const j of jobs) if (j.clientId && !j.archived) jobCount[j.clientId] = (jobCount[j.clientId] ?? 0) + 1;
  return (
    <>
      <div className="mb-6">
        <h2 className="text-[1.75rem] font-bold tracking-tight">Clients</h2>
        <p className="mt-1 text-[15px] text-muted">Who you work for, where invoices go, and how each client pays you.</p>
      </div>
      <ClientList clients={clients} jobCount={jobCount} />
    </>
  );
}
