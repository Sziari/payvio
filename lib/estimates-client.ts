import type { Client, Job } from "@/lib/types";

/** The job's client as shown on estimates: name and address. */
export function clientOf(clients: Client[], job: Pick<Job, "clientId" | "customer">): { name: string; address: string | null } | null {
  const c = clients.find((x) => x.id === job.clientId);
  if (c) return { name: c.name, address: c.address };
  return job.customer ? { name: job.customer, address: null } : null;
}
