"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { brand } from "@/config/brand";
import { requireContext } from "@/lib/data/context";
import { addDays, isValidISODate, todayISO } from "@/lib/dates";
import { appUrl } from "@/lib/env";
import { formatDate } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";
import {
  billedByLine,
  earlierInvoices,
  invoiceLabel,
  invoiceTotals,
  isValidEmail,
  lineKey,
  scheduledValue,
  type CustomerInvoice,
  type CustomerLineItem,
} from "@/lib/customer-invoices";
import { emailSendingConfigured, escapeHtml, sendEmail } from "@/lib/email/send";
import { renderCustomerInvoicePdf } from "@/lib/invoices/customer-pdf";
import { mergeIntoSov, sovTotal } from "@/lib/schedule-of-values";

export type Result = { ok: true; id?: string; message?: string } | { ok: false; error: string };

const Form = z.object({
  billToName: z.string().max(200),
  billToEmail: z.string().max(200),
  billToAddress: z.string().max(500),
  issueDate: z.string(),
  dueDate: z.string(),
  poNumber: z.string().max(60),
  tax: z.string().max(20),
  retentionPercent: z.string().max(10),
  notes: z.string().max(2000),
  lines: z
    .array(z.object({ key: z.string().max(320), description: z.string().max(500), scheduledValue: z.string().max(20), amount: z.string().max(20), retention: z.string().max(10) }))
    .max(200),
});
export type CustomerInvoiceForm = z.infer<typeof Form>;

const canManage = (role: string) => role === "owner" || role === "office_manager";

function refresh(jobId: string | null, id?: string) {
  revalidatePath("/billing");
  revalidatePath("/forecast");
  revalidatePath("/dashboard");
  if (jobId) revalidatePath(`/jobs/${jobId}`, "layout");
  if (jobId && id) revalidatePath(`/jobs/${jobId}/invoices/${id}`);
}

function parse(data: CustomerInvoiceForm, previous: Record<string, number>): Omit<CustomerInvoice, "id" | "number" | "status" | "publicToken" | "sentAt" | "sentTo" | "viewedAt" | "paidAt" | "paidAmountCents" | "voidedAt" | "createdAt" | "jobId"> | string {
  const p = Form.safeParse(data);
  if (!p.success) return "Some fields aren't valid.";
  const d = p.data;
  if (!d.billToName.trim()) return "Who is this invoice for? Add the client or GC name.";
  if (d.billToEmail.trim() && !isValidEmail(d.billToEmail)) return "The client email doesn't look right.";
  if (!isValidISODate(d.issueDate)) return "Pick the invoice date.";
  if (d.dueDate && !isValidISODate(d.dueDate)) return "Pick a valid due date.";
  const lineItems: CustomerLineItem[] = [];
  for (const l of d.lines) {
    const description = l.description.trim();
    if (!description && !l.scheduledValue.trim() && !l.amount.trim()) continue;
    if (!description) return "Every line needs a description.";
    const scheduled = toCents(l.scheduledValue);
    if (scheduled === null || scheduled < 0) return `Add the scheduled value for "${description}".`;
    const amount = l.amount.trim() === "" ? 0 : toCents(l.amount);
    if (amount === null) return `Check the amount for this period on "${description}".`;
    // Older lines have no key and match earlier invoices by description
    const key = !l.key ? undefined : l.key.length <= 320 ? l.key : randomBytes(8).toString("hex");
    const before = previous[lineKey({ key, description })] ?? 0;
    if (before + amount > scheduled)
      return `"${description}" would be billed past its scheduled value. ${formatMoney(Math.max(scheduled - before, 0))} is left to bill on it.`;
    if (before + amount < 0) return `"${description}" can't go below zero billed to date.`;
    const retentionPercent = l.retention.trim() === "" ? null : Number(l.retention);
    if (retentionPercent !== null && (!Number.isFinite(retentionPercent) || retentionPercent < 0 || retentionPercent > 50))
      return `Retention on "${description}" should be between 0 and 50%, or blank.`;
    lineItems.push({ key, description, scheduledValueCents: scheduled, amountCents: amount, ...(retentionPercent !== null ? { retentionPercent } : {}) });
  }
  if (lineItems.length === 0) return "Add at least one line to the schedule of values.";
  const kept = new Set(lineItems.map(lineKey));
  const dropped = Object.entries(previous).find(([k, cents]) => cents !== 0 && !kept.has(k));
  if (dropped) return "A line that was billed on an earlier invoice was removed. Keep it, with nothing billed this period.";
  if (!lineItems.some((l) => l.amountCents !== 0)) return "Enter what was completed this period on at least one line.";
  const retention = d.retentionPercent.trim() === "" ? 0 : Number(d.retentionPercent);
  if (!Number.isFinite(retention) || retention < 0 || retention > 50) return "Retention should be between 0 and 50%.";
  return {
    billToName: d.billToName.trim(),
    billToEmail: d.billToEmail.trim() || null,
    billToAddress: d.billToAddress.trim() || null,
    issueDate: d.issueDate,
    dueDate: d.dueDate || null,
    poNumber: d.poNumber.trim() || null,
    lineItems,
    taxCents: toCents(d.tax) ?? 0,
    retentionPercent: retention,
    notes: d.notes.trim() || null,
  };
}

/** Create a draft (id null) or update an existing draft. */
export async function saveCustomerInvoice(id: string | null, jobId: string, data: CustomerInvoiceForm): Promise<Result> {
  const { repo } = await requireContext();
  const job = await repo.getJob(jobId);
  if (!job) return { ok: false, error: "Job not found." };
  const all = await repo.listCustomerInvoices();
  const existing = id ? all.find((i) => i.id === id) : undefined;
  if (id && !existing) return { ok: false, error: "Invoice not found." };
  // Previously billed: earlier sent/paid invoices on this job (a new invoice comes after all of them)
  const earlier = earlierInvoices(existing ?? { id: "", jobId, number: Number.MAX_SAFE_INTEGER }, all);
  const fields = parse(data, billedByLine(earlier));
  if (typeof fields === "string") return { ok: false, error: fields };
  // The job's schedule of values follows the invoice (new lines, renamed lines, changed values)
  const sov = mergeIntoSov(job.scheduleOfValues ?? [], fields.lineItems);
  await repo.updateJob(jobId, { scheduleOfValues: sov, contractCents: sovTotal(sov) });
  if (id && existing) {
    if (existing.status !== "draft") return { ok: false, error: "Sent invoices can't be edited. Void it and make a copy instead." };
    await repo.updateCustomerInvoice(id, { ...fields, jobId });
    refresh(jobId, id);
    return { ok: true, id };
  }
  const created = await repo.createCustomerInvoice({ ...fields, jobId, publicToken: randomBytes(24).toString("base64url") });
  refresh(jobId, created.id);
  return { ok: true, id: created.id };
}

async function loadInvoice(id: string) {
  const ctx = await requireContext();
  const inv = await ctx.repo.getCustomerInvoice(id);
  if (!inv) throw new Error("Invoice not found.");
  return { ...ctx, inv };
}

/** After sending: status, timeline, and the expected payment in the cash forecast. */
/** Before sending: earlier invoices may have been sent since this one was saved. Never bill past a line's value. */
async function overbilledError(repo: Awaited<ReturnType<typeof requireContext>>["repo"], inv: CustomerInvoice): Promise<string | null> {
  const previous = billedByLine(earlierInvoices(inv, await repo.listCustomerInvoices()));
  for (const l of inv.lineItems) {
    const before = previous[lineKey(l)] ?? 0;
    const value = scheduledValue(l);
    if (l.amountCents > 0 && before + l.amountCents > value)
      return `"${l.description}" would be billed past its value: ${formatMoney(before)} was already billed on earlier invoices, and ${formatMoney(Math.max(value - before, 0))} is left. Edit this invoice before sending it.`;
  }
  return null;
}

async function markSent(
  repo: Awaited<ReturnType<typeof requireContext>>["repo"],
  inv: CustomerInvoice,
  sentTo: string | null,
  sentMethod: NonNullable<CustomerInvoice["sentMethod"]>,
) {
  await repo.updateCustomerInvoice(inv.id, { status: "sent", sentAt: new Date().toISOString(), sentTo, sentMethod });
  const t = invoiceTotals(inv);
  await repo.upsertInvoicePayment(inv.id, {
    jobId: inv.jobId,
    customer: inv.billToName ?? "Client",
    amountCents: t.amountDueCents,
    expectedDate: inv.dueDate ?? addDays(inv.issueDate, 30),
    note: `Invoice ${invoiceLabel(inv.number)}`,
    customerInvoiceId: inv.id,
  });
}

export async function sendCustomerInvoice(id: string, to: string, message: string): Promise<Result> {
  const { repo, user, inv } = await loadInvoice(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can send invoices." };
  if (inv.status === "void") return { ok: false, error: "This invoice is void." };
  if (!isValidEmail(to)) return { ok: false, error: "Enter the client's email address." };
  if (!emailSendingConfigured()) return { ok: false, error: "Email sending isn't set up yet. Use 'Send it yourself' instead." };
  if (inv.status === "draft") {
    const over = await overbilledError(repo, inv);
    if (over) return { ok: false, error: over };
  }

  const company = await repo.getCompany();
  const job = inv.jobId ? await repo.getJob(inv.jobId) : null;
  const t = invoiceTotals(inv);
  const link = `${appUrl()}/i/${inv.publicToken}`;
  const previous = billedByLine(earlierInvoices(inv, await repo.listCustomerInvoices()));
  const pdf = await renderCustomerInvoicePdf(inv, company, job, previous);
  const due = inv.dueDate ? `due ${formatDate(inv.dueDate)}` : "due on receipt";
  const note = message.trim().slice(0, 2000);

  try {
    await sendEmail({
      to: to.trim(),
      fromName: company.name,
      replyTo: company.email || user.email, // replies go to the company, not Payvio
      subject: `Invoice ${invoiceLabel(inv.number)} from ${company.name}${job ? ` - ${job.name}` : ""}`,
      text: `${note ? note + "\n\n" : ""}${company.name} sent you invoice ${invoiceLabel(inv.number)} for ${formatMoney(t.amountDueCents)}, ${due}.\n\nView and pay it: ${link}\n\nThe PDF is attached.`,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#18202f;line-height:1.5">
${note ? `<p>${escapeHtml(note).replace(/\n/g, "<br>")}</p>` : ""}
<p><strong>${escapeHtml(company.name)}</strong> sent you invoice <strong>${invoiceLabel(inv.number)}</strong>${job ? ` for ${escapeHtml(job.name)}` : ""}.</p>
<p style="font-size:24px;font-weight:bold;margin:16px 0">${formatMoney(t.amountDueCents)} <span style="font-size:14px;font-weight:normal;color:#6b7280">${due}</span></p>
<p><a href="${link}" style="display:inline-block;background:#1e2a3b;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">View and pay invoice</a></p>
<p style="color:#6b7280;font-size:13px">The PDF is attached. Sent with ${escapeHtml(brand.name)}.</p></div>`,
      attachments: [{ name: `Invoice-${inv.number}.pdf`, contentType: "application/pdf", bytes: pdf }],
    });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Email not sent." };
  }
  await markSent(repo, inv, to.trim(), "payvio_email");
  refresh(inv.jobId, id);
  return { ok: true, message: `Sent to ${to.trim()}. It's now in your cash forecast for ${formatDate(inv.dueDate ?? addDays(inv.issueDate, 30))}.` };
}

/** "I sent it myself" (from my own email, with the link or PDF). */
export async function markSentManually(id: string, to: string, how: "own_email" | "client_portal" | "other" = "own_email"): Promise<Result> {
  const { repo, user, inv } = await loadInvoice(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can send invoices." };
  if (inv.status === "void") return { ok: false, error: "This invoice is void." };
  if (how === "own_email" && !isValidEmail(to)) return { ok: false, error: "Enter the client's email address first." };
  if (inv.status === "draft") {
    const over = await overbilledError(repo, inv);
    if (over) return { ok: false, error: over };
  }
  await markSent(repo, inv, to.trim() || inv.billToEmail, how);
  refresh(inv.jobId, id);
  return { ok: true, message: "Marked as sent and added to your cash forecast." };
}

export async function recordPayment(id: string, date: string, amount: string, bankTxnId?: string): Promise<Result> {
  const { repo, user, inv } = await loadInvoice(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can record payments." };
  if (inv.status !== "sent") return { ok: false, error: "Only sent invoices can be marked paid." };
  if (!isValidISODate(date) || date > addDays(todayISO(), 1)) return { ok: false, error: "Pick the date you were paid." };
  const cents = toCents(amount);
  if (cents === null || cents <= 0) return { ok: false, error: "Enter the amount you received." };
  await repo.updateCustomerInvoice(id, {
    status: "paid",
    paidAt: date,
    paidAmountCents: cents,
    paidMethod: bankTxnId ? "bank_match" : "recorded",
    paidBankTxnId: bankTxnId ? bankTxnId.slice(0, 100) : null,
  });
  await repo.setInvoicePaymentReceived(id, true);
  refresh(inv.jobId, id);
  const due = invoiceTotals(inv).amountDueCents;
  return {
    ok: true,
    message: cents < due ? `Recorded. ${formatMoney(due - cents)} short of the amount due; add a note or follow up with the client.` : "Payment recorded.",
  };
}

export async function markUnpaid(id: string): Promise<Result> {
  const { repo, user, inv } = await loadInvoice(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can change payments." };
  if (inv.status !== "paid") return { ok: true };
  await repo.updateCustomerInvoice(id, { status: "sent", paidAt: null, paidAmountCents: null, paidMethod: null, paidBankTxnId: null });
  await repo.setInvoicePaymentReceived(id, false);
  refresh(inv.jobId, id);
  return { ok: true };
}

export async function voidInvoice(id: string): Promise<Result> {
  const { repo, user, inv } = await loadInvoice(id);
  if (!canManage(user.role)) return { ok: false, error: "Only the owner or office manager can void invoices." };
  if (inv.status === "paid") return { ok: false, error: "This invoice is paid. Mark it unpaid first." };
  await repo.updateCustomerInvoice(id, { status: "void", voidedAt: new Date().toISOString() });
  await repo.removeInvoicePayment(id);
  refresh(inv.jobId, id);
  return { ok: true, message: "Invoice voided and removed from the forecast." };
}

export async function duplicateInvoice(id: string): Promise<Result> {
  const { repo, inv } = await loadInvoice(id);
  const today = todayISO();
  const copy = await repo.createCustomerInvoice({
    jobId: inv.jobId,
    billToName: inv.billToName,
    billToEmail: inv.billToEmail,
    billToAddress: inv.billToAddress,
    issueDate: today,
    dueDate: inv.dueDate ? addDays(today, 30) : null,
    poNumber: inv.poNumber,
    // A copy of a void invoice re-bills the same work; any other copy starts with nothing billed this period
    lineItems: inv.status === "void" ? inv.lineItems : inv.lineItems.map((l) => ({ ...l, amountCents: 0 })),
    taxCents: inv.taxCents,
    retentionPercent: inv.retentionPercent,
    notes: inv.notes,
    publicToken: randomBytes(24).toString("base64url"),
  });
  refresh(inv.jobId, copy.id);
  return { ok: true, id: copy.id, message: "Copied as a new draft." };
}

export async function deleteDraft(id: string): Promise<Result> {
  const { repo, inv } = await loadInvoice(id);
  if (inv.status !== "draft") return { ok: false, error: "Only drafts can be deleted. Void a sent invoice instead." };
  await repo.deleteCustomerInvoice(id);
  refresh(inv.jobId);
  return { ok: true };
}
