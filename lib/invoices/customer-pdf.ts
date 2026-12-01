import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { invoiceLabel, invoiceTotals, type CustomerInvoice } from "@/lib/customer-invoices";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { readLogo } from "@/lib/company-logo";
import type { Company, Job } from "@/lib/types";

// A clean, printable invoice PDF a GC's AP department can file.

const INK = rgb(0.1, 0.13, 0.18);
const MUTED = rgb(0.42, 0.45, 0.5);
const LINE = rgb(0.88, 0.88, 0.86);

/** Standard PDF fonts only cover basic Latin characters; swap anything else so text never breaks the PDF. */
function clean(s: string | null | undefined): string {
  return (s ?? "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "");
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of clean(text).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) line = next;
      else {
        if (line) out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

/** Address, phone, email (if shown on documents) and license, one per line. */
export function businessLines(c: Company): string[] {
  const street = [c.address, c.address2].filter(Boolean).join(", ");
  const city = [c.city, [c.state, c.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return [street, city, c.phone, c.showEmailOnDocuments ? c.email : null, c.licenseNumber ? `License ${c.licenseNumber}` : null].filter(
    Boolean,
  ) as string[];
}

export async function renderCustomerInvoicePdf(inv: CustomerInvoice, company: Company, job: Job | null): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${clean(company.name)} invoice ${invoiceLabel(inv.number)}`);
  pdf.setAuthor(clean(company.name));
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 612;
  const H = 792;
  const M = 48;
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;

  const text = (s: string, x: number, yy: number, opts: { size?: number; f?: PDFFont; color?: typeof INK } = {}) =>
    page.drawText(clean(s), { x, y: yy, size: opts.size ?? 10, font: opts.f ?? font, color: opts.color ?? INK });
  const right = (s: string, xRight: number, yy: number, opts: { size?: number; f?: PDFFont; color?: typeof INK } = {}) => {
    const f = opts.f ?? font;
    const size = opts.size ?? 10;
    text(s, xRight - f.widthOfTextAtSize(clean(s), size), yy, opts);
  };
  const hr = (yy: number) => page.drawLine({ start: { x: M, y: yy }, end: { x: W - M, y: yy }, thickness: 0.75, color: LINE });

  // Header: logo + company on the left, INVOICE on the right
  right("INVOICE", W - M, y, { size: 22, f: bold });
  const logo = await readLogo(company.logoPath);
  if (logo) {
    try {
      const img = logo.mime === "image/png" ? await pdf.embedPng(logo.bytes) : await pdf.embedJpg(logo.bytes);
      const scale = Math.min(170 / img.width, 56 / img.height, 1);
      const w = img.width * scale;
      const h = img.height * scale;
      page.drawImage(img, { x: M, y: y + 14 - h, width: w, height: h });
      y -= h + 4;
    } catch {
      // An unreadable image shouldn't stop the invoice; fall back to the name only
    }
  }
  text(company.name, M, y, { size: logo ? 12 : 16, f: bold });
  y -= 16;
  for (const l of businessLines(company)) {
    text(l, M, y, { color: MUTED });
    y -= 13;
  }
  let ry = H - M - 22;
  for (const [k, v] of [
    ["Invoice", invoiceLabel(inv.number)],
    ["Date", formatDate(inv.issueDate)],
    ["Due", inv.dueDate ? formatDate(inv.dueDate) : "On receipt"],
    ...(inv.poNumber ? [["PO / Contract", inv.poNumber]] : []),
  ]) {
    right(`${k}:  ${v}`, W - M, ry, { color: k === "Due" ? INK : MUTED, f: k === "Due" ? bold : font });
    ry -= 13;
  }
  y = Math.min(y, ry) - 18;
  hr(y);
  y -= 22;

  // Bill to + job
  text("BILL TO", M, y, { size: 8, f: bold, color: MUTED });
  text("JOB", W / 2, y, { size: 8, f: bold, color: MUTED });
  y -= 14;
  const billLines = [inv.billToName, ...(inv.billToAddress ?? "").split("\n"), inv.billToEmail].filter(Boolean) as string[];
  const jobLines = job ? [job.name, job.jobNumber ? `Job #${job.jobNumber}` : null, job.address, job.city].filter(Boolean) as string[] : ["-"];
  for (let i = 0; i < Math.max(billLines.length, jobLines.length); i++) {
    if (billLines[i]) text(billLines[i], M, y, { f: i === 0 ? bold : font });
    if (jobLines[i]) text(jobLines[i], W / 2, y, { f: i === 0 ? bold : font });
    y -= 13;
  }
  y -= 16;

  // Line items
  const cols = { desc: M + 6, qty: 360, unit: 460, amt: W - M - 6 };
  const tableHeader = () => {
    page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 20, color: rgb(0.96, 0.96, 0.95) });
    text("DESCRIPTION", cols.desc, y, { size: 8, f: bold, color: MUTED });
    right("QTY", cols.qty, y, { size: 8, f: bold, color: MUTED });
    right("UNIT PRICE", cols.unit, y, { size: 8, f: bold, color: MUTED });
    right("AMOUNT", cols.amt, y, { size: 8, f: bold, color: MUTED });
    y -= 24;
  };
  tableHeader();
  for (const l of inv.lineItems) {
    const lines = wrap(l.description, font, 10, 270);
    if (y - lines.length * 13 < 150) {
      page = pdf.addPage([W, H]);
      y = H - M;
      tableHeader();
    }
    lines.forEach((ln, i) => text(ln, cols.desc, y - i * 13));
    right(String(l.quantity), cols.qty, y);
    right(formatMoney(l.unitPriceCents), cols.unit, y);
    right(formatMoney(l.amountCents), cols.amt, y);
    y -= lines.length * 13 + 8;
    hr(y + 4);
    y -= 6;
  }

  // Totals
  const t = invoiceTotals(inv);
  y -= 8;
  const totalRows: [string, string, boolean][] = [
    ["Subtotal", formatMoney(t.subtotalCents), false],
    ...(t.taxCents ? ([["Tax", formatMoney(t.taxCents), false]] as [string, string, boolean][]) : []),
    ...(t.retentionCents
      ? ([
          ["Invoice total", formatMoney(t.totalCents), false],
          [`Less retention (${inv.retentionPercent}%)`, `-${formatMoney(t.retentionCents)}`, false],
        ] as [string, string, boolean][])
      : []),
  ];
  for (const [k, v] of totalRows) {
    right(k, cols.unit, y, { color: MUTED });
    right(v, cols.amt, y);
    y -= 15;
  }
  y -= 14; // room between the last total line and the Amount due bar
  page.drawRectangle({ x: 330, y: y - 8, width: W - M - 330, height: 26, color: rgb(0.12, 0.16, 0.23) });
  text("AMOUNT DUE", 340, y, { size: 10, f: bold, color: rgb(1, 1, 1) });
  right(formatMoney(t.amountDueCents), cols.amt, y, { size: 12, f: bold, color: rgb(1, 1, 1) });
  y -= 40;

  if (inv.notes) {
    text("NOTES", M, y, { size: 8, f: bold, color: MUTED });
    y -= 14;
    for (const ln of wrap(inv.notes, font, 10, W - 2 * M).slice(0, 12)) {
      text(ln, M, y);
      y -= 13;
    }
  }

  page.drawText(clean(`${company.name} · Invoice ${invoiceLabel(inv.number)}`), { x: M, y: 30, size: 8, font, color: MUTED });
  return pdf.save();
}
