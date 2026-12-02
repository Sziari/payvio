"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { costTypes, type CostType } from "@/config/workflows";
import { requireContext } from "@/lib/data/context";
import { toCents } from "@/lib/money";
import { features } from "@/config/features";
import { clientPortals, clientTypes } from "@/config/clients";
import { cleanHttpsUrl } from "@/lib/urls";
import type { NewClient } from "@/lib/data/repo";
import type { Client } from "@/lib/types";
import { randomBytes } from "node:crypto";
import { billedByLine } from "@/lib/customer-invoices";
import { sovTotal, type SovLine } from "@/lib/schedule-of-values";
import { formatMoney } from "@/lib/money";

export type JobFormState = { error?: string } | undefined;

type Repo = Awaited<ReturnType<typeof requireContext>>["repo"];

/** What's been billed on each line of a job (sent and paid invoices). */
async function billedOnJob(repo: Repo, jobId: string): Promise<{ billed: Record<string, number>; changeOrders: SovLine[] }> {
  const [invoices, job] = await Promise.all([repo.listCustomerInvoices(), repo.getJob(jobId)]);
  const billed = billedByLine(invoices.filter((i) => i.jobId === jobId && (i.status === "sent" || i.status === "paid")));
  return { billed, changeOrders: (job?.scheduleOfValues ?? []).filter((l) => l.changeOrder) };
}

/** Read and check the schedule of values sent by the form. Returns the lines, or an error message. */
function parseSov(raw: string, billed: Record<string, number>, changeOrders: SovLine[] = []): SovLine[] | string {
  let rows: unknown;
  try {
    rows = JSON.parse(raw || "[]");
  } catch {
    return "The schedule of values couldn't be read. Try again.";
  }
  if (!Array.isArray(rows) || rows.length > 200) return "The schedule of values couldn't be read. Try again.";
  const lines: SovLine[] = [];
  for (const r of rows as Record<string, unknown>[]) {
    const description = String(r?.description ?? "").trim().slice(0, 300);
    const valueText = String(r?.scheduledValue ?? "");
    if (!description && !valueText.trim()) continue;
    if (!description) return "Every schedule of values line needs a description.";
    const value = toCents(valueText);
    if (value === null || value < 0) return `Add the scheduled value for "${description}".`;
    const key = typeof r.key === "string" && r.key.length > 0 && r.key.length <= 320 ? r.key : randomBytes(8).toString("hex");
    const done = billed[key] ?? 0;
    if (value < done) return `"${description}" has already been billed ${formatMoney(done)}, so its value can't be less than that.`;
    const retText = String(r.retention ?? "").trim();
    const retentionPercent = retText === "" ? null : Number(retText);
    if (retentionPercent !== null && (!Number.isFinite(retentionPercent) || retentionPercent < 0 || retentionPercent > 50))
      return `Retention on "${description}" should be between 0 and 50%, or blank.`;
    lines.push({ key, description, scheduledValueCents: value, retentionPercent });
  }
  // Change orders are managed on their own page; they stay on the schedule as they are
  lines.push(...changeOrders);
  const kept = new Set(lines.map((l) => l.key));
  if (Object.entries(billed).some(([k, c]) => c !== 0 && !kept.has(k)))
    return "A line that's already been billed was removed. It has to stay on the schedule of values.";
  return lines;
}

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

  const onJob = id ? await billedOnJob(repo, id) : { billed: {}, changeOrders: [] };
  const sov = parseSov(String(form.get("sov") ?? "[]"), onJob.billed, onJob.changeOrders);
  if (typeof sov === "string") return { error: sov };

  const text = (k: string) => String(form.get(k) ?? "").trim() || null;
  const input = {
    name,
    jobNumber: text("jobNumber"),
    address: text("address"),
    city: text("city"),
    clientId: client?.id ?? null,
    customer: client?.name ?? null,
    // With a schedule of values, the contract amount is its total
    contractCents: sov.length ? sovTotal(sov) : (contract ?? 0),
    scheduleOfValues: sov,
  };

  let jobId = id;
  // Budgets only change when the budget section is shown, so turning it off never erases saved budgets
  if (id) await repo.updateJob(id, features.jobBudgets ? { ...input, budgets } : input);
  else jobId = (await repo.createJob({ ...input, budgets })).id;

  revalidatePath("/jobs");
  redirect(`/jobs/${jobId}`);
}

export type SovFormState = { error?: string } | undefined;

/** Save just the schedule of values (from the job's Prime contract page). */
export async function saveScheduleOfValues(_prev: SovFormState, form: FormData): Promise<SovFormState> {
  const { repo } = await requireContext();
  const id = String(form.get("id") ?? "");
  const job = await repo.getJob(id);
  if (!job) return { error: "Job not found." };
  const onJob = await billedOnJob(repo, id);
  const sov = parseSov(String(form.get("sov") ?? "[]"), onJob.billed, onJob.changeOrders);
  if (typeof sov === "string") return { error: sov };
  await repo.updateJob(id, { scheduleOfValues: sov, ...(sov.length ? { contractCents: sovTotal(sov) } : {}) });
  revalidatePath("/jobs");
  revalidatePath(`/jobs/${id}`, "layout");
  redirect(`/jobs/${id}/contract`);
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
  paymentPortalName: string;
  paymentPortalUrl: string;
  billingNotes: string;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Check and tidy what was typed in the client form. */
function parseClient(input: ClientInput): NewClient | string {
  const name = input.name.trim().slice(0, 200);
  if (!name) return "Enter the client's name.";
  const email = input.email.trim().slice(0, 200);
  if (email && !EMAIL.test(email)) return "That email address doesn't look right.";
  const additionalEmails = input.additionalEmails
    .split(/[,;\s]+/)
    .map((e) => e.trim())
    .filter(Boolean)
    .slice(0, 10);
  const bad = additionalEmails.find((e) => !EMAIL.test(e));
  if (bad) return `"${bad}" doesn't look like an email address.`;
  const clientType = (clientTypes as readonly string[]).includes(input.clientType) ? input.clientType : null;
  const portalName = (clientPortals as readonly string[]).includes(input.paymentPortalName ?? "") ? input.paymentPortalName : null;
  const portalUrl = cleanHttpsUrl(input.paymentPortalUrl);
  if (portalUrl === "invalid") return "The portal link doesn't look right. Paste the full address, starting with https://";
  return {
    name,
    email: email || null,
    clientType,
    additionalEmails,
    address: input.address.trim().slice(0, 300) || null,
    phone: input.phone.trim().slice(0, 40) || null,
    paymentPortalName: portalName,
    paymentPortalUrl: portalName ? portalUrl : null,
    billingNotes: (input.billingNotes ?? "").trim().slice(0, 1000) || null,
  };
}

export async function addClient(input: ClientInput): Promise<{ ok: true; client: Client } | { ok: false; error: string }> {
  const { repo } = await requireContext();
  const fields = parseClient(input);
  if (typeof fields === "string") return { ok: false, error: fields };
  const existing = (await repo.listClients()).find((c) => c.name.toLowerCase() === fields.name.toLowerCase());
  if (existing) return { ok: false, error: `"${existing.name}" is already in your client list. Pick it from the list.` };
  const client = await repo.createClient(fields);
  revalidatePath("/jobs");
  revalidatePath("/settings/clients");
  return { ok: true, client };
}

export async function updateClient(id: string, input: ClientInput): Promise<{ ok: true; client: Client } | { ok: false; error: string }> {
  const { repo } = await requireContext();
  const fields = parseClient(input);
  if (typeof fields === "string") return { ok: false, error: fields };
  const clients = await repo.listClients();
  const current = clients.find((c) => c.id === id);
  if (!current) return { ok: false, error: "Client not found." };
  if (clients.some((c) => c.id !== id && c.name.toLowerCase() === fields.name.toLowerCase())) return { ok: false, error: `Another client is already called "${fields.name}".` };
  await repo.updateClient(id, fields);
  // Keep the client's name on its jobs in step
  if (current.name !== fields.name) for (const j of (await repo.listJobs()).filter((j) => j.clientId === id)) await repo.updateJob(j.id, { customer: fields.name });
  revalidatePath("/jobs");
  revalidatePath("/settings/clients");
  return { ok: true, client: { ...current, ...fields } };
}
