import { describe, expect, it } from "vitest";
import { toColumns } from "@/lib/data/supabase";
import type { NewClient, NewCustomerInvoice, NewJob, CustomerInvoiceEvents, CompanyPatch } from "@/lib/data/repo";

// Every field the app saves must map to a database column, or live saves fail
// (demo mode doesn't use this mapping, so these mistakes only show up live).
describe("database column mapping", () => {
  it("knows every customer invoice field", () => {
    const inv: Required<NewCustomerInvoice & CustomerInvoiceEvents> = {
      jobId: null, billToName: "", billToEmail: "", billToAddress: "", issueDate: "2026-01-01", dueDate: null,
      poNumber: null, lineItems: [], taxCents: 0, retentionPercent: 0, notes: "Thanks", publicToken: "t",
      status: "draft", sentAt: null, sentTo: null, viewedAt: null, paidAt: null, paidAmountCents: null, voidedAt: null,
      sentMethod: null, paidMethod: null, paidBankTxnId: null,
    };
    expect(() => toColumns(inv)).not.toThrow();
    expect(toColumns(inv).notes).toBe("Thanks");
  });

  it("knows every job and client field", () => {
    const job: Required<NewJob> = {
      name: "", jobNumber: null, address: null, city: null, customer: null, clientId: null, contractCents: 0, scheduleOfValues: [], budgets: {}, archived: false,
    };
    const client: Required<NewClient> = {
      name: "", email: null, clientType: null, additionalEmails: [], address: null, phone: null,
      paymentPortalName: null, paymentPortalUrl: null, billingNotes: null,
    };
    expect(() => toColumns(job)).not.toThrow();
    expect(() => toColumns(client)).not.toThrow();
  });

  it("knows every company field", () => {
    const company: Required<CompanyPatch> = {
      name: "", address: null, city: null, state: null, phone: null, startingCashCents: 0, minCashCents: 0, qboExpenseAccounts: {},
      logoPath: null, email: null, showEmailOnDocuments: true, address2: null, zip: null, licenseNumber: null,
      defaultInvoiceMemo: null, defaultPaymentTermsDays: null, defaultRetentionPercent: null,
      paymentPortalUrl: null, paymentPortalLabel: null, paymentInstructions: null,
      stripeAccountId: null, stripeChargesEnabled: false, stripeDetailsSubmitted: false,
      plaidOriginatorId: null, plaidOriginatorStatus: null,
    };
    expect(() => toColumns(company)).not.toThrow();
  });
});

it("knows every change order field", async () => {
  const { toColumns } = await import("@/lib/data/supabase");
  const co: Required<import("@/lib/data/repo").NewChangeOrder & import("@/lib/data/repo").ChangeOrderEvents> = {
    jobId: "j", title: "t", description: null, lineItems: [], sovLines: [], amountCents: 0, daysAdded: null, publicToken: "x",
    status: "draft", sentAt: null, sentTo: null, viewedAt: null, approvedAt: null, approvedByName: null, declinedAt: null, declineReason: null,
  };
  expect(() => toColumns(co)).not.toThrow();
});

it("knows every estimate field", async () => {
  const { toColumns } = await import("@/lib/data/supabase");
  const e: Required<import("@/lib/data/repo").NewEstimate & import("@/lib/data/repo").EstimateEvents> = {
    jobId: "j", name: "n", rows: [], paymentSchedule: null, summary: null, terms: null, coverPage: false, requireSignature: false,
    expiresOn: null, files: [], format: {}, amountCents: 0, publicToken: "x", status: "draft", sentAt: null, sentTo: null, viewedAt: null,
    acceptedAt: null, acceptedByName: null, declinedAt: null, declineReason: null,
  };
  expect(() => toColumns(e)).not.toThrow();
});
