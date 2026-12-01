import { describe, expect, it } from "vitest";
import { displayStatus, invoiceTimeline, invoiceTotals, isValidEmail, lineAmount, type CustomerInvoice } from "@/lib/customer-invoices";

const base: CustomerInvoice = {
  id: "i1", jobId: "j1", number: 3, status: "draft", billToName: "Summit GC", billToEmail: "ap@summit.com",
  billToAddress: null, issueDate: "2026-12-01", dueDate: "2026-12-31", poNumber: null,
  lineItems: [
    { description: "Slab", quantity: 1, unitPriceCents: 3_000_000, amountCents: 3_000_000 },
    { description: "Curbs", quantity: 2.5, unitPriceCents: 400_000, amountCents: lineAmount(2.5, 400_000) },
  ],
  taxCents: 0, retentionPercent: 10, notes: null, publicToken: "x", sentAt: null, sentTo: null, viewedAt: null,
  paidAt: null, paidAmountCents: null, voidedAt: null, createdAt: "2026-12-01T10:00:00Z",
};

describe("customer invoice totals", () => {
  it("adds lines, holds retention on the work (not tax), and shows amount due", () => {
    const t = invoiceTotals({ ...base, taxCents: 50_000 });
    expect(t.subtotalCents).toBe(4_000_000);
    expect(t.totalCents).toBe(4_050_000);
    expect(t.retentionCents).toBe(400_000);
    expect(t.amountDueCents).toBe(3_650_000);
  });
  it("rounds line amounts to the cent", () => {
    expect(lineAmount(3, 333)).toBe(999);
    expect(lineAmount(0.333, 1000)).toBe(333);
  });
  it("ignores impossible retention values", () => {
    expect(invoiceTotals({ ...base, retentionPercent: -5 }).retentionCents).toBe(0);
    expect(invoiceTotals({ ...base, retentionPercent: 0 }).amountDueCents).toBe(4_000_000);
  });
});

describe("status and timeline", () => {
  it("shows overdue for sent invoices past their due date", () => {
    expect(displayStatus({ status: "sent", dueDate: "2026-11-01" }, "2026-12-01").label).toBe("Overdue");
    expect(displayStatus({ status: "sent", dueDate: "2026-12-31" }, "2026-12-01").label).toBe("Sent");
    expect(displayStatus({ status: "paid", dueDate: "2026-11-01" }, "2026-12-01").label).toBe("Paid");
  });
  it("ticks off created, sent, viewed, paid", () => {
    const steps = invoiceTimeline({ ...base, status: "sent", sentAt: "2026-12-01T12:00:00Z", viewedAt: "2026-12-02T09:00:00Z" });
    expect(steps.map((s) => [s.key, s.done])).toEqual([
      ["created", true],
      ["sent", true],
      ["viewed", true],
      ["paid", false],
    ]);
  });
});

it("checks client emails", () => {
  expect(isValidEmail("ap@summitgc.com")).toBe(true);
  expect(isValidEmail("ap@summit")).toBe(false);
});
