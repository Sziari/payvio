import "server-only";
import {
  extractDocument,
  ExtractionError,
  isSupportedType,
  type ExtractedDocument,
  type ExtractedInvoice,
  type ExtractedPagedInvoice,
} from "@/lib/ai/extract-invoice";
import { extractPages, pdfPageCount } from "@/lib/invoices/split-pdf";
import { isValidISODate, todayISO } from "@/lib/dates";
import { suggestJob } from "@/lib/jobmatch";
import { toCents } from "@/lib/money";
import type { Repo } from "@/lib/data/repo";
import type { Invoice, Job, LineItem } from "@/lib/types";

export const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Turn the AI's answer into invoice fields (cents, checked dates, consistent totals). */
export function fieldsFromExtraction(x: ExtractedInvoice, jobs: Job[]): Partial<Invoice> {
  const fixSign = (c: number) => (x.is_credit_memo && c > 0 ? -c : c);

  const lineItems: LineItem[] = x.line_items.map((l) => ({
    description: l.description.slice(0, 500),
    quantity: l.quantity,
    unitPriceCents: toCents(l.unit_price),
    amountCents: fixSign(toCents(l.amount) ?? 0),
  }));
  const lineSum = lineItems.reduce((s, l) => s + l.amountCents, 0);

  let subtotal = x.subtotal !== null ? fixSign(toCents(x.subtotal)!) : lineSum;
  let tax = x.tax !== null ? fixSign(toCents(x.tax)!) : null;
  let total = x.total !== null ? fixSign(toCents(x.total)!) : null;
  if (total === null) total = subtotal + (tax ?? 0);
  if (tax === null) tax = total - subtotal;
  if (subtotal === 0 && lineItems.length === 0) subtotal = total - tax;

  const suggestion = suggestJob({ shipTo: x.ship_to, jobReference: x.job_reference }, jobs);
  const date = (s: string | null) => (isValidISODate(s) ? s : null);

  return {
    vendorName: x.vendor_name?.trim().slice(0, 200) || null,
    invoiceNumber: x.invoice_number?.trim().slice(0, 100) || null,
    invoiceDate: date(x.invoice_date),
    dueDate: date(x.due_date),
    shipTo: [x.ship_to, x.job_reference && !x.ship_to?.includes(x.job_reference) ? `Ref: ${x.job_reference}` : null]
      .filter(Boolean)
      .join(" · ")
      .slice(0, 500) || null,
    lineItems,
    subtotalCents: subtotal,
    taxCents: tax,
    totalCents: total,
    isCreditMemo: x.is_credit_memo,
    isFinanceCharge: x.is_finance_charge,
    discountPercent: x.early_pay_discount_percent,
    discountDueDate: date(x.discount_due_date),
    costType: x.is_finance_charge ? "Finance charge" : x.suggested_cost_type,
    suggestedJobId: suggestion?.jobId ?? null,
    jobId: suggestion?.jobId ?? null, // pre-selected; a person still confirms
  };
}

/** Invoice numbers a statement page lists that weren't found as invoices in the file. */
export function missingFromStatement(doc: ExtractedDocument): string[] {
  // Statements often print "101" for invoice "INV-0101": compare the digits when there are any.
  const norm = (n: string) => {
    const digits = n.replace(/\D/g, "");
    return (digits || n.toUpperCase().replace(/[^A-Z0-9]/g, "")).replace(/^0+/, "");
  };
  const found = new Set(doc.invoices.map((i) => norm(i.invoice_number ?? "")).filter(Boolean));
  return doc.statement_invoice_numbers.filter((n) => norm(n) && !found.has(norm(n)));
}

/** "Statement.pdf" + "INV-1234" -> "Statement - INV-1234.pdf" */
function partName(original: string | null, inv: ExtractedPagedInvoice, index: number) {
  const base = (original ?? "invoice").replace(/\.pdf$/i, "").slice(0, 120);
  const label = (inv.invoice_number ?? `part ${index + 1}`).replace(/[^\w\-]+/g, "_").slice(0, 40);
  return `${base} - ${label}.pdf`;
}

/**
 * Run AI reading on an invoice that already has its file stored.
 * If the file holds several invoices, the first one stays on this record and the rest
 * become new invoices, each with its own PDF of just its pages. The original file is kept.
 * Returns how many invoices the file turned into. Never throws for AI problems.
 */
export async function runExtraction(repo: Repo, invoice: Invoice, bytes?: Uint8Array): Promise<number> {
  try {
    if (!invoice.filePath || !invoice.fileMime || !isSupportedType(invoice.fileMime)) {
      throw new ExtractionError("This file type can't be read automatically. Fill in the fields by hand.");
    }
    const data = bytes ?? (await repo.downloadFile(invoice.filePath))?.bytes;
    if (!data) throw new ExtractionError("The original file is missing.");

    const doc = await extractDocument(data, invoice.fileMime, todayISO());
    if (doc.document_kind !== "invoices" || doc.invoices.length === 0) {
      await repo.updateInvoice(invoice.id, {
        status: "Needs review",
        extraction: doc,
        extractionError:
          doc.document_kind === "statement_only"
            ? `This is a statement listing ${doc.statement_invoice_numbers.length || "several"} invoices, not the invoices themselves. Upload the invoices, then delete this one.`
            : "This doesn't look like a supplier invoice. Check it, then fill in or delete it.",
      });
      return 1;
    }

    const invoices = [...doc.invoices].sort((a, b) => a.first_page - b.first_page);
    const isPdf = invoice.fileMime === "application/pdf";
    const split = isPdf && invoices.length > 1;
    const pageCount = split ? await pdfPageCount(data) : null;
    const jobs = await repo.listJobs();
    const missing = missingFromStatement(doc);
    const statementNote = missing.length
      ? `The statement in this file also lists invoice${missing.length > 1 ? "s" : ""} ${missing.slice(0, 10).join(", ")}, which ${missing.length > 1 ? "aren't" : "isn't"} in the file. Upload ${missing.length > 1 ? "them" : "it"} separately if you need ${missing.length > 1 ? "them" : "it"}.`
      : null;

    for (const [i, x] of invoices.entries()) {
      const fields = fieldsFromExtraction(x, jobs);
      const vendor = fields.vendorName ? await repo.ensureVendor(fields.vendorName) : null;

      // Give each invoice its own PDF with just its pages (falls back to the whole file).
      let file = { filePath: invoice.filePath, fileName: invoice.fileName, fileMime: invoice.fileMime };
      if (split && pageCount) {
        const part = await extractPages(data, x.first_page, Math.min(x.last_page, pageCount));
        if (part) {
          const name = partName(invoice.fileName, x, i);
          file = { filePath: await repo.uploadFile(name, "application/pdf", part), fileName: name, fileMime: "application/pdf" };
        }
      }

      const patch = {
        ...fields,
        ...file,
        vendorId: vendor?.id ?? null,
        vendorName: vendor?.name ?? fields.vendorName,
        status: "Needs review" as const,
        extraction: { ...x, sourceFile: invoice.filePath, sourceFileName: invoice.fileName, invoicesInFile: invoices.length },
        extractionError: i === 0 ? statementNote : null,
      };
      if (i === 0) await repo.updateInvoice(invoice.id, patch);
      else await repo.createInvoice({ ...patch, source: invoice.source });
    }
    return invoices.length;
  } catch (err) {
    const message = err instanceof ExtractionError ? err.message : "Something went wrong reading this invoice. Fill in the fields by hand.";
    if (!(err instanceof ExtractionError)) console.error("Invoice extraction failed", err);
    await repo.updateInvoice(invoice.id, { status: "Needs review", extractionError: message });
    return 1;
  }
}

/** Store the original file, create the invoice as "Received", then read it with AI. */
export async function receiveInvoiceFile(
  repo: Repo,
  file: { name: string; type: string; bytes: Uint8Array },
  source: "upload" | "email",
): Promise<{ invoice: Invoice; count: number }> {
  const mime = file.type || "application/octet-stream";
  const path = await repo.uploadFile(file.name, mime, file.bytes);
  const invoice = await repo.createInvoice({
    status: "Received",
    filePath: path,
    fileName: file.name.slice(0, 200),
    fileMime: mime,
    source,
  });
  const count = await runExtraction(repo, invoice, file.bytes);
  return { invoice, count };
}
