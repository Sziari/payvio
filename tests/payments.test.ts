import { beforeAll, describe, expect, it } from "vitest";
import Stripe from "stripe";
import { allowedMethods, paymentUpdateFromEvent } from "@/lib/payments/online";
import { displayStatus, invoiceTimeline, type CustomerInvoice } from "@/lib/customer-invoices";

describe("online payments", () => {
  it("always offers bank transfer; cards only up to the limit", () => {
    expect(allowedMethods(500_000)).toEqual(["us_bank_account", "card"]);
    expect(allowedMethods(5_000_000)).toEqual(["us_bank_account"]);
  });

  it("maps Stripe checkout events to invoice updates", () => {
    const base = { invoiceId: "inv", companyId: "co", amountCents: 1_000_000 };
    expect(paymentUpdateFromEvent({ type: "checkout.session.completed", paymentStatus: "paid", ...base })?.outcome).toBe("succeeded");
    // Bank transfers: the checkout completes first, the money clears days later
    expect(paymentUpdateFromEvent({ type: "checkout.session.completed", paymentStatus: "unpaid", ...base })?.outcome).toBe("processing");
    expect(paymentUpdateFromEvent({ type: "checkout.session.async_payment_succeeded", paymentStatus: "paid", ...base })?.outcome).toBe("succeeded");
    expect(paymentUpdateFromEvent({ type: "checkout.session.async_payment_failed", paymentStatus: "unpaid", ...base })?.outcome).toBe("failed");
    // Not one of ours (no invoice metadata) or another event type: ignored
    expect(paymentUpdateFromEvent({ type: "checkout.session.completed", paymentStatus: "paid", ...base, invoiceId: null })).toBeNull();
    expect(paymentUpdateFromEvent({ type: "payment_intent.created", paymentStatus: null, ...base })).toBeNull();
  });

  it("shows a clearing bank payment on the invoice", () => {
    const inv = {
      id: "i", jobId: "j", number: 7, status: "sent", billToName: "Summit", billToEmail: null, billToAddress: null, issueDate: "2026-11-01",
      dueDate: "2026-11-15", poNumber: null, lineItems: [], taxCents: 0, retentionPercent: 0, notes: null, publicToken: "t",
      sentAt: "2026-11-01T00:00:00Z", sentTo: null, viewedAt: null, paidAt: null, paidAmountCents: null, voidedAt: null,
      createdAt: "2026-11-01T00:00:00Z", onlinePaymentStatus: "processing", onlinePaymentMethod: "us_bank_account", onlinePaymentAt: "2026-11-20T00:00:00Z",
    } as CustomerInvoice;
    expect(displayStatus(inv, "2026-12-01").label).toBe("Payment processing"); // not "Overdue"
    expect(invoiceTimeline(inv).find((s) => s.key === "paying")?.label).toBe("Client started an online payment");
  });
});

describe("Stripe webhook signature", () => {
  beforeAll(() => {
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_secret";
  });
  it("accepts events signed by Stripe and rejects anything else", async () => {
    const { verifyWebhook } = await import("@/lib/payments/stripe");
    const payload = JSON.stringify({ id: "evt_1", object: "event", type: "checkout.session.completed", data: { object: {} } });
    const good = new Stripe("sk_test_dummy").webhooks.generateTestHeaderString({ payload, secret: "whsec_test_secret" });
    expect(verifyWebhook(payload, good).type).toBe("checkout.session.completed");
    const forged = new Stripe("sk_test_dummy").webhooks.generateTestHeaderString({ payload, secret: "whsec_wrong" });
    expect(() => verifyWebhook(payload, forged)).toThrow();
    expect(() => verifyWebhook(payload, null)).toThrow();
  });
});

describe("subscription status", async () => {
  const { subscriptionSummary } = await import("@/lib/subscriptions");
  const s = (status: string, cancel = false) => ({ plan: "pro", status, currentPeriodEnd: null, trialEnd: null, cancelAtPeriodEnd: cancel, hasCustomer: true });
  it("says where the company stands in plain English", () => {
    expect(subscriptionSummary(null)).toMatchObject({ label: "No plan yet", active: false });
    expect(subscriptionSummary(s("trialing"))).toMatchObject({ label: "Free trial", active: true });
    expect(subscriptionSummary(s("active", true)).label).toBe("Active, ends at period end");
    expect(subscriptionSummary(s("past_due"))).toMatchObject({ tone: "danger", active: true });
    expect(subscriptionSummary(s("canceled")).active).toBe(false);
  });
});

describe("Pay by bank with Plaid", () => {
  it("counts the invoice paid only when the money is available in the company's Plaid Ledger", async () => {
    const { plaidTransferOutcome } = await import("@/lib/payments/online");
    expect(plaidTransferOutcome("pending")).toBe("processing");
    expect(plaidTransferOutcome("posted")).toBe("processing");
    expect(plaidTransferOutcome("settled")).toBe("processing");
    expect(plaidTransferOutcome("funds_available")).toBe("succeeded");
    expect(plaidTransferOutcome("failed")).toBe("failed");
    expect(plaidTransferOutcome("cancelled")).toBe("failed");
    expect(plaidTransferOutcome("returned")).toBe("failed");
    expect(plaidTransferOutcome("something_new")).toBeNull();
  });

  it("tracks the payout to the company's bank", async () => {
    const { plaidPayoutOutcome } = await import("@/lib/payments/online");
    expect(plaidPayoutOutcome("pending")).toBe("moving");
    expect(plaidPayoutOutcome("posted")).toBe("moving");
    expect(plaidPayoutOutcome("settled")).toBe("sent");
    expect(plaidPayoutOutcome("failed")).toBe("failed");
    expect(plaidPayoutOutcome("returned")).toBe("failed");
  });

  it("only collects for a company whose own Plaid business check is approved", async () => {
    const { plaidPayoutReady } = await import("@/lib/payments/online");
    expect(plaidPayoutReady({ plaidOriginatorId: null, plaidOriginatorStatus: "approved" })).toBe(false);
    expect(plaidPayoutReady({ plaidOriginatorId: "x", plaidOriginatorStatus: "under_review" })).toBe(false);
    expect(plaidPayoutReady({ plaidOriginatorId: "x", plaidOriginatorStatus: "approved" })).toBe(true);
  });
});
