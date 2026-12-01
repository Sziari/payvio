import { describe, expect, it } from "vitest";
import { matchDeposits } from "@/lib/payment-match";
import type { CustomerInvoice } from "@/lib/customer-invoices";

const inv = (p: Partial<CustomerInvoice> & { id: string }): CustomerInvoice =>
  ({
    jobId: "j", number: 1, status: "sent", billToName: "Descor Builders", billToEmail: null, billToAddress: null, issueDate: "2026-12-01",
    dueDate: "2026-12-31", poNumber: null, lineItems: [{ description: "Work", amountCents: 1_000_000 }], taxCents: 0, retentionPercent: 10,
    notes: null, publicToken: "t", sentAt: "2026-12-01T20:00:00Z", sentTo: null, viewedAt: null, paidAt: null, paidAmountCents: null,
    voidedAt: null, createdAt: "2026-12-01T20:00:00Z", ...p,
  }) as CustomerInvoice;
const txn = (id: string, date: string, cents: number, name = "ACH DEPOSIT") => ({ id, accountId: "a", date, name, amountCents: -cents, pending: false });

describe("bank deposit matching", () => {
  it("finds a deposit for the amount due after the invoice was sent", () => {
    const m = matchDeposits([inv({ id: "i1" })], [txn("t0", "2026-11-20", 900_000), txn("t1", "2026-12-10", 900_000)]);
    expect(m).toEqual([{ invoiceId: "i1", txn: expect.objectContaining({ id: "t1" }), amountCents: 900_000, nameMatch: false }]);
  });
  it("prefers the deposit with the client's name, and uses each deposit once", () => {
    const m = matchDeposits(
      [inv({ id: "i1" }), inv({ id: "i2", billToName: "Summit GC", sentAt: "2026-12-02T00:00:00Z" })],
      [txn("t1", "2026-12-05", 900_000, "WIRE FROM SUMMIT GC"), txn("t2", "2026-12-06", 900_000, "DESCOR BUILDERS INC ACH")],
    );
    expect(m.map((x) => [x.invoiceId, x.txn.id, x.nameMatch])).toEqual([
      ["i1", "t2", true],
      ["i2", "t1", true],
    ]);
  });
  it("ignores money out, pending deposits, other amounts and deposits already used", () => {
    const out = { id: "o", accountId: "a", date: "2026-12-05", name: "x", amountCents: 900_000, pending: false };
    const pending = { ...txn("p", "2026-12-05", 900_000), pending: true };
    expect(matchDeposits([inv({ id: "i1" })], [out, pending, txn("t", "2026-12-05", 123)])).toEqual([]);
    expect(matchDeposits([inv({ id: "i1" })], [txn("u", "2026-12-05", 900_000)], new Set(["u"]))).toEqual([]);
  });
});

describe("client views", async () => {
  const { markInvoiceViewed } = await import("@/lib/data/public-invoice");
  const { demoStore } = await import("@/lib/data/demo");
  it("records the first view and counts every open", async () => {
    const inv = demoStore().customerInvoices.find((i) => i.publicToken === "demo-token-2")!;
    const first = inv.viewedAt;
    await markInvoiceViewed("demo-token-2");
    await markInvoiceViewed("demo-token-2");
    expect(inv.viewCount).toBe(2);
    expect(inv.viewedAt).toBe(first); // the first-viewed date doesn't move
    expect(inv.lastViewedAt).toBeTruthy();
  });
});
