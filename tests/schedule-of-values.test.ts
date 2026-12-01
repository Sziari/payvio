import { describe, expect, it } from "vitest";
import { contractSplit, jobSchedule, mergeIntoSov, startingLines, withChangeOrder, type SovLine } from "@/lib/schedule-of-values";
import { contractStatus } from "@/lib/contract-status";

const sov: SovLine[] = [
  { key: "a", description: "Mobilization", scheduledValueCents: 1_000_000 },
  { key: "b", description: "Paving", scheduledValueCents: 2_800_000 },
];

describe("schedule of values", () => {
  it("a job's first invoice starts from its schedule of values", () => {
    expect(startingLines(sov, null)).toEqual(sov);
  });
  it("later invoices keep their lines and pick up lines added to the job", () => {
    const latest = [{ key: "a", description: "Mobilization", scheduledValueCents: 1_000_000, amountCents: 1_000_000 }];
    expect(startingLines(sov, latest).map((l) => l.key)).toEqual(["a", "b"]);
  });
  it("a line added on an invoice joins the schedule; approved change orders are counted separately", () => {
    const merged = mergeIntoSov(sov, [{ key: "c", description: "Extra striping", scheduledValueCents: 150_000, amountCents: 0 }]);
    expect(merged.at(-1)).toEqual({ key: "c", description: "Extra striping", scheduledValueCents: 150_000, retentionPercent: null });
    const entries = [{ key: "co-1", description: "CO-1: Add bollards", scheduledValueCents: 250_000, changeOrder: true }];
    const withCo = withChangeOrder(merged, entries);
    expect(withCo.at(-1)).toMatchObject({ description: "CO-1: Add bollards", changeOrder: true });
    expect(contractSplit(withCo)).toEqual({ originalCents: 3_950_000, changeOrdersCents: 250_000 });
    expect(withChangeOrder(withCo, entries)).toHaveLength(withCo.length);
  });
  it("shows what's been billed per line (sent and paid only)", () => {
    const inv = (status: "draft" | "sent" | "paid", amount: number, number: number) => ({
      jobId: "j", number, status, lineItems: [{ key: "a", description: "Mobilization", scheduledValueCents: 1_000_000, amountCents: amount }],
    });
    const { lines, billed } = jobSchedule({ id: "j", scheduleOfValues: sov }, [inv("paid", 400_000, 1), inv("draft", 600_000, 2)]);
    expect(lines).toHaveLength(2);
    expect(billed).toEqual({ a: 400_000 });
  });
});

describe("contract status", () => {
  const base = { taxCents: 0, retentionPercent: 0 };
  const line = (c: number) => [{ description: "x", amountCents: c }];
  it("splits billed work into paid, processing (not due) and unpaid (past due)", () => {
    const s = contractStatus(
      3_800_000,
      [
        { ...base, status: "paid", dueDate: "2026-01-01", lineItems: line(1_000_000) },
        { ...base, status: "sent", dueDate: "2026-12-31", lineItems: line(500_000) },
        { ...base, status: "sent", dueDate: "2026-11-01", lineItems: line(300_000) },
        { ...base, status: "draft", dueDate: null, lineItems: line(999_999) },
      ],
      "2026-12-01",
    );
    expect(s).toEqual({ totalCents: 3_800_000, paidCents: 1_000_000, processingCents: 500_000, unpaidCents: 300_000, balanceCents: 2_000_000 });
  });
});

describe("change order pricing", async () => {
  const { changeOrderTotals, changeOrderSovEntries } = await import("@/lib/change-orders");
  it("cost x qty plus markup; margin is profit as % of the total", () => {
    const t = changeOrderTotals([
      { description: "Bollards", unitCostCents: 40_000, quantity: 4, unit: "ea", markupPercent: 25 },
      { description: "Labor", unitCostCents: 9_500, quantity: 8, unit: "hr", markupPercent: 25 },
    ]);
    expect(t).toEqual({ costCents: 236_000, totalCents: 295_000, marginPercent: 20 });
  });
  it("approval adds its prime contract lines to the schedule of values", () => {
    const e = changeOrderSovEntries({ id: "x", number: 2, title: "Bollards", amountCents: 295_000, sovLines: [] });
    expect(e).toEqual([{ key: "co-x-1", description: "CO-2: Bollards", scheduledValueCents: 295_000, changeOrder: true }]);
  });
});
