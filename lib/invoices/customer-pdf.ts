import "server-only";
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { invoiceLabel, invoiceSummary, progressTable, type CustomerInvoice } from "@/lib/customer-invoices";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { readLogo } from "@/lib/company-logo";
import type { Company, Job } from "@/lib/types";
import { businessLines } from "@/lib/invoices/business-lines";

export { businessLines };

// A clean, printable invoice PDF a GC's AP department can file.

const INK = rgb(0.1, 0.13, 0.18);
const MUTED = rgb(0.42, 0.45, 0.5);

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

const dash = (cents: number) => (cents ? formatMoney(cents) : "-");

/**
 * Progress-billing invoice, landscape letter: header with logo, bill-to / project / dates,
 * schedule of values (scheduled, previous, this period, to date, %, balance), memo and totals.
 */
export async function renderCustomerInvoicePdf(
  inv: CustomerInvoice,
  company: Company,
  job: Job | null,
  previous: Record<string, number> = {},
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${clean(company.name)} invoice ${invoiceLabel(inv.number)}`);
  pdf.setAuthor(clean(company.name));
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 792;
  const H = 612;
  const M = 40;
  const pages: PDFPage[] = [];
  const newPage = () => {
    const p = pdf.addPage([W, H]);
    pages.push(p);
    return p;
  };
  let page = newPage();
  let y = H - M;

  type Opts = { size?: number; f?: PDFFont; color?: typeof INK };
  const text = (s: string, x: number, yy: number, o: Opts = {}) =>
    page.drawText(clean(s), { x, y: yy, size: o.size ?? 9, font: o.f ?? font, color: o.color ?? INK });
  const right = (s: string, xRight: number, yy: number, o: Opts = {}) => {
    const f = o.f ?? font;
    text(s, xRight - f.widthOfTextAtSize(clean(s), o.size ?? 9), yy, o);
  };
  const rule = (yy: number, thickness: number) =>
    page.drawLine({ start: { x: M, y: yy }, end: { x: W - M, y: yy }, thickness, color: INK });

  // Header: "Invoice #N", company details; logo on the right
  const logo = await readLogo(company.logoPath);
  if (logo) {
    try {
      const img = logo.mime === "image/png" ? await pdf.embedPng(logo.bytes) : await pdf.embedJpg(logo.bytes);
      const scale = Math.min(150 / img.width, 80 / img.height, 1);
      page.drawImage(img, { x: W - M - img.width * scale, y: H - M - img.height * scale + 6, width: img.width * scale, height: img.height * scale });
    } catch {
      // An unreadable image shouldn't stop the invoice
    }
  }
  text(`Invoice ${invoiceLabel(inv.number)}`, M, y - 18, { size: 22, f: bold });
  y -= 38;
  text(company.name, M, y, { size: 9.5, f: bold });
  y -= 12.5;
  for (const l of businessLines(company)) {
    text(l, M, y, { size: 9 });
    y -= 12;
  }
  y = Math.min(y, H - M - 95) - 8;
  rule(y, 1.5);
  y -= 16;

  // Invoice to | Project | Due | Issued
  const colX = [M + 6, M + 300, M + 545, M + 630];
  const heads = ["Invoice to", "Project", "Due", "Issued"];
  heads.forEach((h, i) => text(h, colX[i], y, { size: 8, f: bold }));
  y -= 17;
  text(inv.billToName ?? "", colX[0], y, { size: 12.5, f: bold });
  text(job?.name ?? "-", colX[1], y, { size: 12.5, f: bold });
  text(inv.dueDate ? formatDate(inv.dueDate, "numeric") : "On receipt", colX[2], y, { size: 12.5, f: bold });
  text(formatDate(inv.issueDate, "numeric"), colX[3], y, { size: 12.5, f: bold });
  const billLines = [...(inv.billToAddress ?? "").split("\n"), inv.poNumber ? `PO / Contract ${inv.poNumber}` : null].filter(Boolean) as string[];
  const jobLines = job ? ([[job.address, job.city].filter(Boolean).join(", "), job.jobNumber ? `Job #${job.jobNumber}` : null].filter(Boolean) as string[]) : [];
  let ly = y - 13;
  for (let i = 0; i < Math.max(billLines.length, jobLines.length); i++) {
    if (billLines[i]) text(billLines[i], colX[0], ly, { size: 8 });
    if (jobLines[i]) text(jobLines[i], colX[1], ly, { size: 8 });
    ly -= 11.5;
  }
  y = ly - 6;
  rule(y, 1.5);
  y -= 30;

  // Schedule of values
  const progress = progressTable(inv, previous);
  const R = [M + 300, M + 392, M + 500, M + 594, M + 628, W - M - 6]; // right edges of the number columns
  const tableHeader = () => {
    text("Description", M + 2, y, { size: 8, f: bold });
    ["Scheduled value", "Prev. completed", "Completed this period", "Completed to date", "%", "Balance to finish"].forEach((h, i) =>
      right(h, R[i], y, { size: 8, f: bold }),
    );
    y -= 10;
    rule(y, 1);
    y -= 15;
  };
  tableHeader();
  const row = (cells: string[], desc: string, o: { boldThis?: boolean; f?: PDFFont } = {}) => {
    const lines = wrap(desc, o.f ?? font, 8.5, 220);
    lines.forEach((ln, i) => text(ln, M + 2, y - i * 11, { size: 8.5, f: o.f }));
    cells.forEach((c, i) => right(c, R[i], y, { size: 8.5, f: i === 2 && o.boldThis ? bold : o.f }));
    y -= (lines.length - 1) * 11 + 9;
  };
  for (const r of progress.rows) {
    if (y < 150) {
      page = newPage();
      y = H - M - 10;
      tableHeader();
    }
    row([formatMoney(r.scheduledCents), dash(r.previousCents), dash(r.thisPeriodCents), dash(r.toDateCents), `${r.percent}%`, formatMoney(r.balanceCents)], r.description, { boldThis: true });
    rule(y, 0.6);
    y -= 14;
  }
  page.drawLine({ start: { x: M, y: y + 12 }, end: { x: W - M, y: y + 12 }, thickness: 2, color: INK });
  y -= 4;
  const t = progress.totals;
  row([formatMoney(t.scheduledCents), dash(t.previousCents), dash(t.thisPeriodCents), dash(t.toDateCents), `${t.percent}%`, formatMoney(t.balanceCents)], "Contract totals", { f: bold, boldThis: true });
  y -= 40;

  // Memo (left) and totals (right)
  const summary = invoiceSummary(inv, progress);
  const needed = summary.length * 18 + 40;
  if (y - needed < M) {
    page = newPage();
    y = H - M - 10;
  }
  const sx = W - M - 250;
  let my = y;
  if (inv.notes) {
    text("Memo", M, my, { size: 10, f: bold });
    my -= 26;
    for (const ln of wrap(inv.notes, font, 9.5, 330).slice(0, 8)) {
      text(ln, M + 40, my, { size: 9.5 });
      my -= 13;
    }
    my -= 10;
  }
  const howToPay = [company.paymentInstructions, company.paymentPortalUrl ? `${company.paymentPortalLabel || "Pay online"}: ${company.paymentPortalUrl}` : null]
    .filter(Boolean)
    .join("\n");
  if (howToPay) {
    text("How to pay", M, my, { size: 10, f: bold });
    my -= 16;
    for (const ln of wrap(howToPay, font, 9, 330).slice(0, 8)) {
      text(ln, M, my, { size: 9 });
      my -= 12;
    }
  }
  for (const r of summary.slice(0, -1)) {
    text(r.label, sx, y, { size: 10, f: bold });
    right(`${r.negative ? "-" : ""}${formatMoney(r.cents)}`, W - M, y, { size: 12, f: bold });
    y -= 18;
  }
  page.drawLine({ start: { x: sx, y: y + 4 }, end: { x: W - M, y: y + 4 }, thickness: 0.75, color: INK });
  y -= 22;
  const balance = summary[summary.length - 1];
  text(balance.label, sx, y, { size: 10.5, f: bold });
  right(formatMoney(balance.cents), W - M, y - 2, { size: 18, f: bold });

  // PAID / VOID stamp on the first page
  const stamp = inv.status === "paid" ? "PAID" : inv.status === "void" ? "VOID" : null;
  if (stamp) {
    const size = 130;
    const w = bold.widthOfTextAtSize(stamp, size);
    const angle = (35 * Math.PI) / 180;
    pages[0].drawText(stamp, {
      x: W / 2 - (w / 2) * Math.cos(angle) + (size / 3) * Math.sin(angle),
      y: H / 2 - 60 - (w / 2) * Math.sin(angle),
      size,
      font: bold,
      color: stamp === "PAID" ? rgb(0.13, 0.6, 0.38) : MUTED,
      opacity: 0.28,
      rotate: degrees(35),
    });
  }

  pages.forEach((p, i) =>
    p.drawText(clean(`${company.name} · Invoice ${invoiceLabel(inv.number)}${pages.length > 1 ? ` · Page ${i + 1} of ${pages.length}` : ""}`), {
      x: M,
      y: 20,
      size: 7.5,
      font,
      color: MUTED,
    }),
  );
  return pdf.save();
}
