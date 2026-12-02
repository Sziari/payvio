"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { brand } from "@/config/brand";
import { requireContext } from "@/lib/data/context";
import { appUrl } from "@/lib/env";
import { formatMoney, toCents } from "@/lib/money";
import { isValidEmail } from "@/lib/customer-invoices";
import { changeOrderLabel, changeOrderSovEntries, changeOrderTotals, type ChangeOrder, type ChangeOrderLine } from "@/lib/change-orders";
import { sovTotal, withChangeOrder } from "@/lib/schedule-of-values";
import { emailSendingConfigured, escapeHtml, sendEmail } from "@/lib/email/send";

export type Result = { ok: true; id?: string; message?: string } | { ok: false; error: string };
export type ChangeOrderForm = {
  title: string;
  description: string;
  daysAdded: string;
  lines: { description: string; unitCost: string; quantity: string; unit: string; markup: string }[];
  sov: { description: string; amount: string }[];
};

type Repo = Awaited<ReturnType<typeof requireContext>>["repo"];
const canManage = (role: string) => role === "owner" || role === "office_manager";

function refresh(jobId: string, id?: string) {
  revalidatePath(`/jobs/${jobId}`, "layout");
  if (id) revalidatePath(`/jobs/${jobId}/change-orders/${id}`);
}

function parse(f: ChangeOrderForm) {
  const title = String(f.title ?? "").trim().slice(0, 200);
  if (!title) return "Give the change order a short title, for example \"Add 4 bollards\".";
  const lineItems: ChangeOrderLine[] = [];
  for (const l of (f.lines ?? []).slice(0, 200)) {
    const description = String(l.description ?? "").trim().slice(0, 500);
    if (!description && !String(l.unitCost ?? "").trim()) continue;
    if (!description) return "Every line item needs a description.";
    const unitCostCents = toCents(String(l.unitCost ?? ""));
    if (unitCostCents === null) return `Add a unit cost for "${description}". Use a minus sign for a credit.`;
    const quantity = String(l.quantity ?? "").trim() === "" ? 1 : Number(l.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) return `Check the quantity on "${description}".`;
    const markupPercent = String(l.markup ?? "").trim() === "" ? 0 : Number(l.markup);
    if (!Number.isFinite(markupPercent) || markupPercent < 0 || markupPercent > 500) return `Check the markup on "${description}".`;
    lineItems.push({ description, unitCostCents, quantity, unit: String(l.unit ?? "").trim().slice(0, 10) || null, markupPercent });
  }
  if (!lineItems.length) return "Add at least one line item with its cost.";
  const amount = changeOrderTotals(lineItems).totalCents;
  const sovLines = [];
  for (const s of (f.sov ?? []).slice(0, 50)) {
    const description = String(s.description ?? "").trim().slice(0, 300);
    if (!description && !String(s.amount ?? "").trim()) continue;
    const cents = toCents(String(s.amount ?? ""));
    if (!description || cents === null) return "Each 'Add to prime contract' line needs a description and an amount.";
    sovLines.push({ description, amountCents: cents });
  }
  const sovSum = sovLines.reduce((t, l) => t + l.amountCents, 0);
  if (sovLines.length && sovSum !== amount)
    return `The prime contract lines add up to ${formatMoney(sovSum)}, but the change order total is ${formatMoney(amount)}. Make them match.`;
  const daysText = String(f.daysAdded ?? "").trim();
  const days = daysText === "" ? null : Number(daysText);
  if (days !== null && (!Number.isInteger(days) || Math.abs(days) > 365)) return "Schedule impact should be a whole number of days.";
  return { title, description: String(f.description ?? "").trim().slice(0, 5000) || null, lineItems, sovLines, amountCents: amount, daysAdded: days };
}

/** Create a draft (id null) or update a draft. */
export async function saveChangeOrder(id: string | null, jobId: string, form: ChangeOrderForm, approve = false): Promise<Result> {
  const { repo, user } = await requireContext();
  if (approve && !canManage(user.role)) return { ok: false, error: "Only the owner or office manager can approve change orders." };
  if (!(await repo.getJob(jobId))) return { ok: false, error: "Job not found." };
  const fields = parse(form);
  if (typeof fields === "string") return { ok: false, error: fields };
  if (id) {
    const co = await repo.getChangeOrder(id);
    if (!co || co.jobId !== jobId) return { ok: false, error: "Change order not found." };
    if (co.status !== "draft" && co.status !== "declined")
      return { ok: false, error: "This change order was already sent. Void it and make a new one to change it." };
    await repo.updateChangeOrder(id, { ...fields, status: "draft", declinedAt: null, declineReason: null });
    if (approve) return markChangeOrderApproved(id, user.fullName || user.email || "Approved in Payvio");
    refresh(jobId, id);
    return { ok: true, id };
  }
  const co = await repo.createChangeOrder({ ...fields, jobId, publicToken: randomBytes(24).toString("base64url") });
  if (approve) {
    const r = await markChangeOrderApproved(co.id, user.fullName || user.email || "Approved in Payvio");
    return r.ok ? { ...r, id: co.id } : r;
  }
  refresh(jobId, co.id);
  return { ok: true, id: co.id };
}

async function load(id: string) {
  const ctx = await requireContext();
  const co = await ctx.repo.getChangeOrder(id);
  if (!co) throw new Error("Change order not found.");
  return { ...ctx, co };
}

/** Approved: the amount joins the job's schedule of values and contract total. */
export async function addApprovedToJob(repo: Repo, co: ChangeOrder): Promise<void> {
  const job = await repo.getJob(co.jobId);
  if (!job) return;
  const sov = withChangeOrder(job.scheduleOfValues ?? [], changeOrderSovEntries(co));
  await repo.updateJob(job.id, { scheduleOfValues: sov, contractCents: sovTotal(sov) });
}

export async function sendChangeOrder(id: string, to: string, message: string): Promise<Result> {
  const { repo, user, co } = await load(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can send change orders." };
  if (co.status !== "draft" && co.status !== "sent") return { ok: false, error: "Only drafts can be sent." };
  if (!isValidEmail(to)) return { ok: false, error: "Enter the client's email address." };
  if (!emailSendingConfigured()) return { ok: false, error: "Email sending isn't set up yet. Use 'Send it yourself' instead." };
  const [company, job] = await Promise.all([repo.getCompany(), repo.getJob(co.jobId)]);
  const link = `${appUrl()}/co/${co.publicToken}`;
  const label = changeOrderLabel(co.number);
  const note = message.trim().slice(0, 2000);
  try {
    await sendEmail({
      to: to.trim(),
      fromName: company.name,
      replyTo: company.email || user.email, // replies go to the company, not Payvio
      subject: `Change order ${label} from ${company.name}${job ? ` - ${job.name}` : ""}: please review`,
      text: `${note ? note + "\n\n" : ""}${company.name} sent you change order ${label} (${co.title}) for ${formatMoney(co.amountCents)}.\n\nReview and approve it here: ${link}`,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#18202f;line-height:1.5">
${note ? `<p>${escapeHtml(note).replace(/\n/g, "<br>")}</p>` : ""}
<p><strong>${escapeHtml(company.name)}</strong> sent you change order <strong>${label}</strong>${job ? ` for ${escapeHtml(job.name)}` : ""}: ${escapeHtml(co.title)}.</p>
<p style="font-size:24px;font-weight:bold;margin:16px 0">${formatMoney(co.amountCents)}</p>
<p><a href="${link}" style="display:inline-block;background:#1e2a3b;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">Review and approve</a></p>
<p style="color:#6b7280;font-size:13px">Sent with ${escapeHtml(brand.name)}.</p></div>`,
    });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Email not sent." };
  }
  await repo.updateChangeOrder(id, { status: "sent", sentAt: new Date().toISOString(), sentTo: to.trim() });
  refresh(co.jobId, id);
  return { ok: true, message: `Sent to ${to.trim()}. You'll see here when they approve it.` };
}

/** "I sent it myself" (link copied into my own email). */
export async function markChangeOrderSent(id: string, to: string): Promise<Result> {
  const { repo, user, co } = await load(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can send change orders." };
  if (co.status !== "draft") return { ok: false, error: "Only drafts can be sent." };
  await repo.updateChangeOrder(id, { status: "sent", sentAt: new Date().toISOString(), sentTo: to.trim() || null });
  refresh(co.jobId, id);
  return { ok: true, message: "Marked as sent. When the client approves it from the link, it's added to the contract." };
}

/** The client approved another way (signed paper, email): record it. */
export async function markChangeOrderApproved(id: string, approvedBy: string): Promise<Result> {
  const { repo, user, co } = await load(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can approve change orders." };
  if (co.status !== "draft" && co.status !== "sent") return { ok: false, error: "This change order can't be approved now." };
  const name = approvedBy.trim().slice(0, 120);
  if (!name) return { ok: false, error: "Who approved it? Enter their name." };
  await repo.updateChangeOrder(id, { status: "approved", approvedAt: new Date().toISOString(), approvedByName: name });
  await addApprovedToJob(repo, (await repo.getChangeOrder(id)) ?? co);
  refresh(co.jobId, id);
  return { ok: true, message: "Approved and added to the contract. You can bill it on the next invoice." };
}

export async function markChangeOrderDeclined(id: string, reason: string): Promise<Result> {
  const { repo, user, co } = await load(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can change this." };
  if (co.status !== "sent") return { ok: false, error: "Only change orders waiting for approval can be declined." };
  await repo.updateChangeOrder(id, { status: "declined", declinedAt: new Date().toISOString(), declineReason: reason.trim().slice(0, 1000) || null });
  refresh(co.jobId, id);
  return { ok: true, message: "Marked as declined. You can edit it and send it again." };
}

export async function voidChangeOrder(id: string): Promise<Result> {
  const { repo, user, co } = await load(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can void change orders." };
  if (co.status === "approved") return { ok: false, error: "Approved change orders are part of the contract and can't be voided. Make a credit change order instead." };
  await repo.updateChangeOrder(id, { status: "void" });
  refresh(co.jobId, id);
  return { ok: true, message: "Voided. The client link no longer accepts an approval." };
}

export async function deleteChangeOrderDraft(id: string): Promise<Result> {
  const { repo, co } = await load(id);
  if (co.status !== "draft") return { ok: false, error: "Only drafts can be deleted." };
  await repo.deleteChangeOrder(id);
  refresh(co.jobId);
  return { ok: true };
}
