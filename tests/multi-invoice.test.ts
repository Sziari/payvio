import { beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import type { ExtractedDocument, ExtractedPagedInvoice } from "@/lib/ai/extract-invoice";

// The AI call is replaced with a fixed answer; everything else (splitting, job matching, saving) is real.
const aiAnswer = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/lib/ai/extract-invoice", async (orig) => {
  const real = await orig<typeof import("@/lib/ai/extract-invoice")>();
  return { ...real, extractDocument: vi.fn(async () => aiAnswer.current) };
});

import { missingFromStatement, receiveInvoiceFile } from "@/lib/invoices/process";
import { extractPages, pdfPageCount } from "@/lib/invoices/split-pdf";
import { DemoRepo, demoStore } from "@/lib/data/demo";

async function makePdf(pages: number) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([612, 792]);
  return doc.save();
}

const inv = (p: Partial<ExtractedPagedInvoice>): ExtractedPagedInvoice => ({
  vendor_name: "Build-Tek, Inc.",
  invoice_number: null,
  invoice_date: "2026-11-02",
  due_date: "2026-12-02",
  ship_to: null,
  job_reference: null,
  line_items: [],
  subtotal: 100,
  tax: 0,
  total: 100,
  is_credit_memo: false,
  is_finance_charge: false,
  early_pay_discount_percent: null,
  discount_due_date: null,
  suggested_cost_type: "Material",
  notes: null,
  first_page: 1,
  last_page: 1,
  ...p,
});

describe("PDF page splitting", () => {
  it("copies just the requested pages", async () => {
    const pdf = await makePdf(5);
    const part = await extractPages(pdf, 2, 4);
    expect(await pdfPageCount(part!)).toBe(3);
  });
  it("refuses bad page ranges instead of guessing", async () => {
    const pdf = await makePdf(3);
    expect(await extractPages(pdf, 0, 1)).toBeNull();
    expect(await extractPages(pdf, 3, 2)).toBeNull();
    expect(await extractPages(pdf, 2, 9)).toBeNull();
    expect(await extractPages(new Uint8Array([1, 2, 3]), 1, 1)).toBeNull();
  });
});

describe("statement check", () => {
  it("lists invoice numbers on the statement that aren't in the file", () => {
    const doc: ExtractedDocument = {
      document_kind: "invoices",
      invoices: [inv({ invoice_number: "INV-0101" }), inv({ invoice_number: "102" })],
      statement_invoice_numbers: ["INV-101", "102", "103"],
      statement_total: 300,
    };
    expect(missingFromStatement(doc)).toEqual(["103"]);
  });
});

describe("one file with several invoices", () => {
  beforeEach(() => {
    (globalThis as { __payvioDemo?: unknown }).__payvioDemo = undefined; // fresh sample data
  });

  it("becomes one invoice per invoice, each with its own pages and job", async () => {
    // Page 1 = statement, pages 2-4 = three invoices for three different jobs
    aiAnswer.current = {
      document_kind: "invoices",
      statement_invoice_numbers: ["A-1", "A-2", "A-3", "A-4"],
      statement_total: 1000,
      invoices: [
        inv({ invoice_number: "A-2", ship_to: "114 Lyford Drive, Tiburon", total: 200, subtotal: 200, first_page: 3, last_page: 3 }),
        inv({ invoice_number: "A-1", ship_to: "2700 Plaza Court, Dixon", total: 100, subtotal: 100, first_page: 2, last_page: 2 }),
        inv({ invoice_number: "A-3", job_reference: "Job 2405", total: 300, subtotal: 300, first_page: 4, last_page: 4 }),
      ],
    } satisfies ExtractedDocument;

    const repo = new DemoRepo();
    const before = (await repo.listInvoices()).length;
    const { invoice, count } = await receiveInvoiceFile(
      repo,
      { name: "Statement & invoices.pdf", type: "application/pdf", bytes: await makePdf(4) },
      "upload",
    );
    expect(count).toBe(3);

    const all = await repo.listInvoices();
    expect(all.length).toBe(before + 3);
    const created = all.filter((i) => i.vendorName === "Build-Tek, Inc.").sort((a, b) => a.invoiceNumber!.localeCompare(b.invoiceNumber!));
    expect(created.map((i) => [i.invoiceNumber, i.jobId, i.totalCents])).toEqual([
      ["A-1", "job-dixon", 10000],
      ["A-2", "job-tiburon", 20000],
      ["A-3", "job-napa", 30000],
    ]);

    // The first invoice (in page order) keeps the original record; each has its own 1-page PDF
    expect(created[0].id).toBe(invoice.id);
    for (const c of created) {
      expect(c.status).toBe("Needs review");
      const file = demoStore().files.get(c.filePath!);
      expect(await pdfPageCount(file!.bytes)).toBe(1);
      expect(c.fileName).toContain(c.invoiceNumber!);
    }
    // The statement lists A-4, which isn't in the file
    expect(created[0].extractionError).toContain("A-4");
    expect(created[1].extractionError).toBeNull();
  });

  it("a single invoice keeps the original file", async () => {
    aiAnswer.current = {
      document_kind: "invoices",
      statement_invoice_numbers: [],
      statement_total: null,
      invoices: [inv({ invoice_number: "S-1", first_page: 1, last_page: 2 })],
    } satisfies ExtractedDocument;
    const repo = new DemoRepo();
    const { invoice, count } = await receiveInvoiceFile(repo, { name: "one.pdf", type: "application/pdf", bytes: await makePdf(2) }, "upload");
    expect(count).toBe(1);
    const saved = await repo.getInvoice(invoice.id);
    expect(saved!.fileName).toBe("one.pdf");
    expect(saved!.extractionError).toBeNull();
  });

  it("a statement with no invoices is flagged, not counted", async () => {
    aiAnswer.current = {
      document_kind: "statement_only",
      statement_invoice_numbers: ["A-1", "A-2"],
      statement_total: 300,
      invoices: [],
    } satisfies ExtractedDocument;
    const repo = new DemoRepo();
    const { invoice } = await receiveInvoiceFile(repo, { name: "stmt.pdf", type: "application/pdf", bytes: await makePdf(1) }, "upload");
    const saved = await repo.getInvoice(invoice.id);
    expect(saved!.confirmedAt).toBeNull();
    expect(saved!.extractionError).toContain("statement listing 2 invoices");
  });
});
