import { describe, expect, it } from "vitest";
import { estimateToSov, estimateTotals, groupTotals, paymentAmounts, type EstimateRow } from "@/lib/estimates";

const rows: EstimateRow[] = [
  { type: "group", description: "Site work" },
  { type: "item", description: "Grading", unitCostCents: 100_000, quantity: 2, unit: "day", markupPercent: 25 },
  { type: "group", description: "Paving" },
  { type: "item", description: "Asphalt", unitCostCents: 1_000, quantity: 1_000, unit: "sf", markupPercent: 20 },
  { type: "fee", description: "Bond", percent: 2 },
];

describe("estimates", () => {
  it("prices items with markup and fees on everything above", () => {
    // 2,000 cost -> 2,500; 10,000 cost -> 12,000; bond 2% of 14,500 = 290
    expect(estimateTotals(rows)).toEqual({ costCents: 1_229_000, totalCents: 1_479_000, marginPercent: 16.9 });
    expect(groupTotals(rows)).toEqual([
      { description: "Site work", totalCents: 250_000 },
      { description: "Paving", totalCents: 1_200_000 },
    ]);
  });
  it("payment schedule adds up exactly", () => {
    const p = paymentAmounts([{ description: "On signing", percent: 33.3 }, { description: "Midway", percent: 33.3 }, { description: "Final", percent: 33.4 }], 1_000_001);
    expect(p.reduce((t, s) => t + s.amountCents, 0)).toBe(1_000_001);
  });
  it("accepted estimate becomes the schedule of values (payment schedule first, else groups)", () => {
    const sov = estimateToSov({ id: "e", rows, paymentSchedule: [{ description: "Deposit", percent: 50 }, { description: "Final", percent: 50 }] });
    expect(sov.map((s) => [s.description, s.scheduledValueCents])).toEqual([["Deposit", 739_500], ["Final", 739_500]]);
    const byGroup = estimateToSov({ id: "e", rows, paymentSchedule: null });
    expect(byGroup.map((s) => [s.description, s.scheduledValueCents])).toEqual([["Site work", 250_000], ["Paving", 1_200_000], ["Bond", 29_000]]);
  });
});
