"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { costTypes, type CostType } from "@/config/workflows";
import { requireContext } from "@/lib/data/context";
import { toCents } from "@/lib/money";
import { features } from "@/config/features";
import { clientTypes } from "@/config/clients";
import type { Client } from "@/lib/types";

export type JobFormState = { error?: string } | undefined;

export async function saveJob(_prev: JobFormState, form: FormData): Promise<JobFormState> {
  const { repo } = await requireContext();
  const id = String(form.get("id") ?? "");
  const name = String(form.get("name") ?? "").trim();
  if (!name) return { error: "Give the job a name." };

  const contract = toCents(String(form.get("contract") ?? ""));
  if (contract !== null && contract < 0) return { error: "Contract amount can't be negative." };

  const budgets: Partial<Record<CostType, number>> = {};
  for (const t of costTypes) {
    const v = toCents(String(form.get(`budget:${t}`) ?? ""));
    if (v !== null && v !== 0) budgets[t] = v;
  }

  const clientId = String(form.get("clientId") ?? "");
  const client = clientId ? (await repo.listClients()).find((c) => c.id === clientId) : undefined;
  if (clientId && !client) return { error: "That client couldn't be found. Pick it again." };

  const text = (k: string) => String(form.get(k) ?? "").trim() || null;
  const input = {
    name,
    jobNumber: text("jobNumber"),
    address: text("address"),
    city: text("city"),
    clientId: client?.id ?? null,
    customer: client?.name ?? null,
    contractCents: contract ?? 0,
  };

  let jobId = id;
  // Budgets only change when the budget section is shown, so turning it off never erases saved budgets
  if (id) await repo.updateJob(id, features.jobBudgets ? { ...input, budgets } : input);
  else jobId = (await repo.createJob({ ...input, budgets })).id;

  revalidatePath("/jobs");
  redirect(`/jobs/${jobId}`);
}

export async function setJobArchived(id: string, archived: boolean) {
  const { repo } = await requireContext();
  await repo.updateJob(id, { archived });
  revalidatePath("/jobs");
  revalidatePath(`/jobs/${id}`);
}

export type ClientInput = {
  name: string;
  email: string;
  clientType: string;
  additionalEmails: string;
  address: string;
  phone: string;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function addClient(input: ClientInput): Promise<{ ok: true; client: Client } | { ok: false; error: string }> {
  const { repo } = await requireContext();
  const name = input.name.trim().slice(0, 200);
  if (!name) return { ok: false, error: "Enter the client's name." };
  const existing = (await repo.listClients()).find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (existing) return { ok: false, error: `"${existing.name}" is already in your client list. Pick it from the list.` };
  const email = input.email.trim().slice(0, 200);
  if (email && !EMAIL.test(email)) return { ok: false, error: "That email address doesn't look right." };
  const additionalEmails = input.additionalEmails
    .split(/[,;\s]+/)
    .map((e) => e.trim())
    .filter(Boolean)
    .slice(0, 10);
  const bad = additionalEmails.find((e) => !EMAIL.test(e));
  if (bad) return { ok: false, error: `"${bad}" doesn't look like an email address.` };
  const clientType = (clientTypes as readonly string[]).includes(input.clientType) ? input.clientType : null;

  const client = await repo.createClient({
    name,
    email: email || null,
    clientType,
    additionalEmails,
    address: input.address.trim().slice(0, 300) || null,
    phone: input.phone.trim().slice(0, 40) || null,
  });
  revalidatePath("/jobs");
  return { ok: true, client };
}
