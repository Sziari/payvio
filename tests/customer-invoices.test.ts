import { describe, expect, it } from "vitest";
import {
  billedByLine,
  displayStatus,
  earlierInvoices,
  invoiceSummary,
  invoiceTimeline,
  invoiceTotals,
  isValidEmail,
  lineAmount,
  progressTable,
  retentionLabel,
  type CustomerInvoice,
} from "@/lib/customer-invoices";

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

describe("progress billing (schedule of values)", () => {
  // Matches the sample invoice: $38,000 contract, $10,000 billed this period on line 1
  const sov = (amounts: [number, number, number]) => [
    { key: "a", description: "Mobilization ADA Handicap Parking Asphalt", scheduledValueCents: 1_000_000, amountCents: amounts[0] },
    { key: "b", description: "Progressive 2nd Payment 50%", scheduledValueCents: 1_900_000, amountCents: amounts[1] },
    { key: "c", description: "Final Payment 100%", scheduledValueCents: 900_000, amountCents: amounts[2] },
  ];
  const first: CustomerInvoice = { ...base, number: 1, status: "paid", retentionPercent: 0, lineItems: sov([1_000_000, 0, 0]), paidAmountCents: 1_000_000 };
  const second: CustomerInvoice = { ...base, id: "i2", number: 2, status: "draft", retentionPercent: 0, lineItems: sov([0, 950_000, 0]) };

  it("first invoice: completed to date, %, balance to finish", () => {
    const p = progressTable(first, {});
    expect(p.rows[0]).toMatchObject({ previousCents: 0, thisPeriodCents: 1_000_000, toDateCents: 1_000_000, percent: 100, balanceCents: 0 });
    expect(p.totals).toMatchObject({ scheduledCents: 3_800_000, toDateCents: 1_000_000, percent: 26, balanceCents: 2_800_000 });
    const s = invoiceSummary(first, p);
    expect(s.map((r) => [r.label, r.cents])).toEqual([
      ["Completed to date", 1_000_000],
      ["Invoice total", 1_000_000],
      ["Payment", 1_000_000],
      ["Balance due", 0],
    ]);
  });

  it("next invoice picks up what was billed before", () => {
    const prev = billedByLine(earlierInvoices(second, [first, second]));
    const p = progressTable(second, prev);
    expect(p.rows[0]).toMatchObject({ previousCents: 1_000_000, thisPeriodCents: 0, percent: 100 });
    expect(p.rows[1]).toMatchObject({ previousCents: 0, thisPeriodCents: 950_000, percent: 50, balanceCents: 950_000 });
    expect(p.totals.toDateCents).toBe(1_950_000);
    expect(invoiceSummary(second, p).at(-1)).toEqual({ label: "Balance due", cents: 950_000 });
  });

  it("only counts earlier sent or paid invoices on the same job", () => {
    const voided = { ...first, id: "v", number: 0, status: "void" as const };
    const otherJob = { ...first, id: "o", jobId: "j2" };
    const later = { ...first, id: "l", number: 9 };
    expect(earlierInvoices(second, [voided, otherJob, later, second])).toEqual([]);
  });

  it("older simple invoices still work (line value = amount)", () => {
    const p = progressTable(base, {});
    expect(p.totals).toMatchObject({ scheduledCents: 4_000_000, toDateCents: 4_000_000, percent: 100, balanceCents: 0 });
  });
});

describe("retention per schedule-of-values line", () => {
  it("uses each line's own % and falls back to the invoice's %", () => {
    const inv = {
      ...base,
      retentionPercent: 10,
      lineItems: [
        { key: "m", description: "Mobilization", scheduledValueCents: 500_000, amountCents: 500_000, retentionPercent: 0 },
        { key: "s", description: "Slab", scheduledValueCents: 2_000_000, amountCents: 1_000_000 },
        { key: "c", description: "Curbs", scheduledValueCents: 1_000_000, amountCents: 400_000, retentionPercent: 5 },
      ],
    };
    const t = invoiceTotals(inv);
    expect(t.retentionCents).toBe(0 + 100_000 + 20_000);
    expect(t.amountDueCents).toBe(1_900_000 - 120_000);
    expect(retentionLabel(inv)).toBe(""); // rates differ by line
    expect(retentionLabel({ ...inv, lineItems: inv.lineItems.slice(1, 2) })).toBe(" (10%)");
  });
});
