"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { brand } from "@/config/brand";
import { estimateConfig } from "@/config/estimates";
import { requireContext } from "@/lib/data/context";
import { appUrl } from "@/lib/env";
import { isValidISODate } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";
import { isValidEmail } from "@/lib/customer-invoices";
import { estimateFormat, estimateLabel, estimateToSov, estimateTotals, type Estimate, type EstimateFormat, type EstimateRow, type PaymentStep } from "@/lib/estimates";
import { sovTotal } from "@/lib/schedule-of-values";
import { estimateFileType, removeEstimateFile, storeEstimateFile } from "@/lib/estimate-files";
import { emailSendingConfigured, escapeHtml, sendEmail } from "@/lib/email/send";

export type Result = { ok: true; id?: string; message?: string } | { ok: false; error: string };

export type EstimateForm = {
  name: string;
  rows: { type: "item" | "group" | "fee"; description: string; unitCost: string; quantity: string; unit: string; markup: string; percent: string }[];
  paymentEnabled: boolean;
  payments: { description: string; percent: string }[];
  summaryEnabled: boolean;
  summary: string;
  termsEnabled: boolean;
  terms: string;
  coverPage: boolean;
  requireSignature: boolean;
  expiresEnabled: boolean;
  expiresOn: string;
  format: EstimateFormat;
};

type Repo = Awaited<ReturnType<typeof requireContext>>["repo"];
const canManage = (role: string) => role === "owner" || role === "office_manager";

function refresh(jobId: string, id?: string) {
  revalidatePath(`/jobs/${jobId}`, "layout");
  if (id) revalidatePath(`/jobs/${jobId}/estimates/${id}`);
}

function parse(f: EstimateForm) {
  const name = String(f.name ?? "").trim().slice(0, 200);
  if (!name) return "Give the estimate a name.";
  const rows: EstimateRow[] = [];
  for (const r of (f.rows ?? []).slice(0, 500)) {
    const description = String(r.description ?? "").trim().slice(0, 500);
    if (r.type === "group") {
      if (description) rows.push({ type: "group", description });
      continue;
    }
    if (r.type === "fee") {
      if (!description && !String(r.percent ?? "").trim()) continue;
      const percent = Number(r.percent);
      if (!description || !Number.isFinite(percent) || percent < 0 || percent > 100) return "Each % fee needs a name and a percent between 0 and 100.";
      rows.push({ type: "fee", description, percent });
      continue;
    }
    if (!description && !String(r.unitCost ?? "").trim()) continue;
    if (!description) return "Every line item needs a description.";
    const unitCostCents = toCents(String(r.unitCost ?? ""));
    if (unitCostCents === null) return `Add a unit cost for "${description}".`;
    const quantity = String(r.quantity ?? "").trim() === "" ? 1 : Number(r.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) return `Check the quantity on "${description}".`;
    const markupPercent = String(r.markup ?? "").trim() === "" ? 0 : Number(r.markup);
    if (!Number.isFinite(markupPercent) || markupPercent < 0 || markupPercent > 500) return `Check the markup on "${description}".`;
    rows.push({ type: "item", description, unitCostCents, quantity, unit: String(r.unit ?? "").trim().slice(0, 10) || null, markupPercent });
  }
  if (!rows.some((r) => r.type === "item")) return "Add at least one line item with its cost.";

  let paymentSchedule: PaymentStep[] | null = null;
  if (f.paymentEnabled) {
    paymentSchedule = [];
    for (const p of (f.payments ?? []).slice(0, 30)) {
      const description = String(p.description ?? "").trim().slice(0, 200);
      if (!description && !String(p.percent ?? "").trim()) continue;
      const percent = Number(p.percent);
      if (!description || !Number.isFinite(percent) || percent <= 0) return "Each payment needs a description and a percent.";
      paymentSchedule.push({ description, percent });
    }
    const sum = Math.round(paymentSchedule.reduce((t, p) => t + p.percent, 0) * 100) / 100;
    if (!paymentSchedule.length) return "Add at least one payment, or untick Add payment schedule.";
    if (sum !== 100) return `The payment schedule adds up to ${sum}%. It needs to add up to 100%.`;
  }
  const expiresOn = f.expiresEnabled ? String(f.expiresOn ?? "") : "";
  if (f.expiresEnabled && !isValidISODate(expiresOn)) return "Pick the date the estimate expires.";

  return {
    name,
    rows,
    paymentSchedule,
    summary: f.summaryEnabled ? String(f.summary ?? "").trim().slice(0, 10_000) || null : null,
    terms: f.termsEnabled ? String(f.terms ?? "").trim().slice(0, 20_000) || null : null,
    coverPage: !!f.coverPage,
    requireSignature: !!f.requireSignature,
    expiresOn: expiresOn || null,
    format: (Object.fromEntries(
      Object.entries(estimateFormat(null)).map(([k, d]) => [k, typeof f.format?.[k as keyof EstimateFormat] === "boolean" ? f.format[k as keyof EstimateFormat] : d]),
    ) as EstimateFormat),
    amountCents: estimateTotals(rows).totalCents,
  };
}

/** Create a draft (id null) or update a draft / declined estimate. */
export async function saveEstimate(id: string | null, jobId: string, form: EstimateForm): Promise<Result> {
  const { repo } = await requireContext();
  if (!(await repo.getJob(jobId))) return { ok: false, error: "Job not found." };
  const fields = parse(form);
  if (typeof fields === "string") return { ok: false, error: fields };
  if (id) {
    const est = await repo.getEstimate(id);
    if (!est || est.jobId !== jobId) return { ok: false, error: "Estimate not found." };
    if (est.status !== "draft" && est.status !== "declined") return { ok: false, error: "This estimate was already sent. Void it and make a copy to change it." };
    await repo.updateEstimate(id, { ...fields, status: "draft", declinedAt: null, declineReason: null });
    refresh(jobId, id);
    return { ok: true, id };
  }
  const est = await repo.createEstimate({ ...fields, jobId, files: [], publicToken: randomBytes(24).toString("base64url") });
  refresh(jobId, est.id);
  return { ok: true, id: est.id };
}

async function load(id: string) {
  const ctx = await requireContext();
  const est = await ctx.repo.getEstimate(id);
  if (!est) throw new Error("Estimate not found.");
  return { ...ctx, est };
}

export async function uploadEstimateFile(id: string, form: FormData): Promise<Result> {
  const { repo, company, est } = await (async () => {
    const l = await load(id);
    return { ...l, company: await l.repo.getCompany() };
  })();
  if (est.status !== "draft" && est.status !== "declined") return { ok: false, error: "Files can only be added to a draft." };
  if (est.files.length >= estimateConfig.maxFiles) return { ok: false, error: `Up to ${estimateConfig.maxFiles} files per estimate.` };
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a file." };
  if (file.size > estimateConfig.maxFileBytes) return { ok: false, error: "That file is over 4 MB. Try a smaller PDF or photo." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = estimateFileType(bytes);
  if (!mime) return { ok: false, error: "Attach a PDF, PNG or JPG." };
  const path = await storeEstimateFile(company.id, est.id, bytes, mime, file.name);
  await repo.updateEstimate(id, { files: [...est.files, { name: file.name.slice(0, 120), path, mime, size: file.size }] });
  refresh(est.jobId, id);
  return { ok: true, message: "File attached." };
}

export async function removeEstimateFileAction(id: string, path: string): Promise<Result> {
  const { repo, est } = await load(id);
  if (est.status !== "draft" && est.status !== "declined") return { ok: false, error: "Files can only be changed on a draft." };
  if (!est.files.some((f) => f.path === path)) return { ok: false, error: "File not found." };
  await repo.updateEstimate(id, { files: est.files.filter((f) => f.path !== path) });
  await removeEstimateFile(path);
  refresh(est.jobId, id);
  return { ok: true };
}

/** Accepted: if the job has no schedule of values yet, the estimate becomes it (and sets the contract amount). */
export async function applyAcceptedEstimate(repo: Repo, est: Estimate): Promise<string> {
  const job = await repo.getJob(est.jobId);
  if (!job) return "";
  if ((job.scheduleOfValues ?? []).some((l) => !l.changeOrder)) return " The job already had a schedule of values, so it was left as is.";
  const sov = [...estimateToSov(est), ...(job.scheduleOfValues ?? [])];
  await repo.updateJob(job.id, { scheduleOfValues: sov, contractCents: sovTotal(sov) });
  return " It's now the job's schedule of values.";
}

export async function sendEstimate(id: string, to: string, message: string): Promise<Result> {
  const { repo, user, est } = await load(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can send estimates." };
  if (est.status !== "draft" && est.status !== "sent") return { ok: false, error: "Only drafts can be sent." };
  if (!isValidEmail(to)) return { ok: false, error: "Enter the client's email address." };
  if (!emailSendingConfigured()) return { ok: false, error: "Email sending isn't set up yet. Use 'Send it yourself' instead." };
  const [company, job] = await Promise.all([repo.getCompany(), repo.getJob(est.jobId)]);
  const link = `${appUrl()}/e/${est.publicToken}`;
  const note = message.trim().slice(0, 2000);
  try {
    await sendEmail({
      to: to.trim(),
      fromName: company.name,
      replyTo: company.email || user.email, // replies go to the company, not Payvio
      subject: `Estimate ${estimateLabel(est.number)} from ${company.name}: ${est.name}`,
      text: `${note ? note + "\n\n" : ""}${company.name} sent you an estimate for ${est.name}${job ? ` (${job.name})` : ""}: ${formatMoney(est.amountCents)}.\n\nView and accept it here: ${link}`,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#18202f;line-height:1.5">
${note ? `<p>${escapeHtml(note).replace(/\n/g, "<br>")}</p>` : ""}
<p><strong>${escapeHtml(company.name)}</strong> sent you an estimate: <strong>${escapeHtml(est.name)}</strong>.</p>
<p style="font-size:24px;font-weight:bold;margin:16px 0">${formatMoney(est.amountCents)}</p>
<p><a href="${link}" style="display:inline-block;background:#1e2a3b;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">View estimate</a></p>
<p style="color:#6b7280;font-size:13px">Sent with ${escapeHtml(brand.name)}.</p></div>`,
    });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Email not sent." };
  }
  await repo.updateEstimate(id, { status: "sent", sentAt: new Date().toISOString(), sentTo: to.trim() });
  refresh(est.jobId, id);
  return { ok: true, message: `Sent to ${to.trim()}.` };
}

export async function markEstimateSent(id: string, to: string): Promise<Result> {
  const { repo, user, est } = await load(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can send estimates." };
  if (est.status !== "draft") return { ok: false, error: "Only drafts can be sent." };
  await repo.updateEstimate(id, { status: "sent", sentAt: new Date().toISOString(), sentTo: to.trim() || null });
  refresh(est.jobId, id);
  return { ok: true, message: "Marked as sent. You'll see here when the client accepts it." };
}

export async function markEstimateAccepted(id: string, name: string): Promise<Result> {
  const { repo, user, est } = await load(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can do this." };
  if (est.status !== "draft" && est.status !== "sent") return { ok: false, error: "This estimate can't be accepted now." };
  const who = name.trim().slice(0, 120);
  if (!who) return { ok: false, error: "Who accepted it? Enter their name." };
  await repo.updateEstimate(id, { status: "accepted", acceptedAt: new Date().toISOString(), acceptedByName: who });
  const extra = await applyAcceptedEstimate(repo, est);
  refresh(est.jobId, id);
  return { ok: true, message: `Marked accepted.${extra}` };
}

export async function markEstimateDeclined(id: string, reason: string): Promise<Result> {
  const { repo, user, est } = await load(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can do this." };
  if (est.status !== "sent") return { ok: false, error: "Only estimates waiting for the client can be declined." };
  await repo.updateEstimate(id, { status: "declined", declinedAt: new Date().toISOString(), declineReason: reason.trim().slice(0, 1000) || null });
  refresh(est.jobId, id);
  return { ok: true, message: "Marked as declined. You can edit it and send it again." };
}

export async function voidEstimate(id: string): Promise<Result> {
  const { repo, user, est } = await load(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can void estimates." };
  if (est.status === "accepted") return { ok: false, error: "Accepted estimates can't be voided." };
  await repo.updateEstimate(id, { status: "void" });
  refresh(est.jobId, id);
  return { ok: true, message: "Voided. The client link no longer accepts it." };
}

/** Copy any estimate into a new draft (files are not copied). */
export async function duplicateEstimate(id: string): Promise<Result> {
  const { repo, est } = await load(id);
  const copy = await repo.createEstimate({
    jobId: est.jobId,
    name: `${est.name} (copy)`,
    rows: est.rows,
    paymentSchedule: est.paymentSchedule,
    summary: est.summary,
    terms: est.terms,
    coverPage: est.coverPage,
    requireSignature: est.requireSignature,
    expiresOn: null,
    files: [],
    format: est.format,
    amountCents: est.amountCents,
    publicToken: randomBytes(24).toString("base64url"),
  });
  refresh(est.jobId, copy.id);
  return { ok: true, id: copy.id, message: "Copied as a new draft." };
}

export async function deleteEstimateDraft(id: string): Promise<Result> {
  const { repo, est } = await load(id);
  if (est.status !== "draft") return { ok: false, error: "Only drafts can be deleted." };
  for (const f of est.files) await removeEstimateFile(f.path);
  await repo.deleteEstimate(id);
  refresh(est.jobId);
  return { ok: true };
}
