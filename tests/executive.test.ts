import { describe, expect, it } from "vitest";
import { executiveSummary, type ExecutiveInput } from "@/lib/executive";
import { buildSampleData } from "@/lib/data/sample";
import type { CustomerInvoice } from "@/lib/customer-invoices";

const today = "2026-12-01";
const inv = (p: Partial<CustomerInvoice> & { id: string }): CustomerInvoice => ({
  jobId: "job-dixon", number: 1, status: "sent", billToName: "Westbrook Builders", billToEmail: null, billToAddress: null,
  issueDate: "2026-10-01", dueDate: "2026-10-31", poNumber: null, lineItems: [{ description: "Work", amountCents: 1_000_000 }],
  taxCents: 0, retentionPercent: 10, notes: null, publicToken: "t", sentAt: "2026-10-01T00:00:00Z", sentTo: null, viewedAt: null,
  paidAt: null, paidAmountCents: null, voidedAt: null, createdAt: "2026-10-01T00:00:00Z", ...p,
});

function input(over: Partial<ExecutiveInput> = {}): ExecutiveInput {
  const s = buildSampleData();
  return {
    today, company: { ...s.company, id: "c", inboundSlug: "x" }, accounts: [], bills: s.invoices, payments: [], recurring: s.recurring,
    jobs: s.jobs, invoices: [], changeOrders: [], estimates: [], ...over,
  };
}

describe("executive dashboard", () => {
  it("ages what clients owe and keeps retention separate", () => {
    const r = executiveSummary(input({ invoices: [inv({ id: "a" }), inv({ id: "b", dueDate: "2026-12-20", billToName: "Summit GC" })] }));
    // Amount due after 10% retention: one not due yet, one 31 days late (due Oct 31)
    expect(r.money.aging.map((b) => b.cents)).toEqual([900_000, 0, 900_000, 0, 0]);
    expect(r.money.retentionCents).toBe(200_000);
    expect(r.money.latePayers).toEqual([{ name: "Westbrook Builders", cents: 900_000 }]);
  });
  it("flags a job whose costs are ahead of its billing", () => {
    const r = executiveSummary(input({ invoices: [inv({ id: "a", lineItems: [{ description: "Work", amountCents: 100_000 }] })] }));
    const dixon = r.jobs.find((j) => j.id === "job-dixon")!;
    expect(dixon.flag).toBe("red"); // $2,145.60 of costs vs $1,000 billed
    expect(r.jobs[0].flag).toBe("red"); // worst first
    expect(r.alerts.some((a) => a.text.startsWith("Dixon Warehouse Slab"))).toBe(true);
  });
  it("backlog is contract left to bill on active jobs", () => {
    const r = executiveSummary(input());
    const contracts = buildSampleData().jobs.reduce((t, j) => t + j.contractCents, 0);
    expect(r.pipeline.backlogCents).toBe(contracts);
  });
});
