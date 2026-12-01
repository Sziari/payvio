// Customer invoices (billing GCs / clients). Pure helpers, safe to unit-test and use in the browser.

export type CustomerLineItem = {
  description: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number; // quantity x unit price, rounded to the cent
};

export type CustomerInvoiceStatus = "draft" | "sent" | "paid" | "void";

export type CustomerInvoice = {
  id: string;
  jobId: string | null;
  number: number;
  status: CustomerInvoiceStatus;
  billToName: string | null;
  billToEmail: string | null;
  billToAddress: string | null;
  issueDate: string;
  dueDate: string | null;
  poNumber: string | null;
  lineItems: CustomerLineItem[];
  taxCents: number;
  retentionPercent: number;
  notes: string | null;
  publicToken: string;
  sentAt: string | null;
  sentTo: string | null;
  viewedAt: string | null;
  paidAt: string | null;
  paidAmountCents: number | null;
  voidedAt: string | null;
  createdAt: string;
};

export type InvoiceTotals = {
  subtotalCents: number;
  taxCents: number;
  totalCents: number; // subtotal + tax
  retentionCents: number; // held back by the GC until the job is done
  amountDueCents: number; // what the client should pay now
};

export function lineAmount(quantity: number, unitPriceCents: number): number {
  return Math.round(quantity * unitPriceCents);
}

/** Retention is held on the work (subtotal), not on tax. */
export function invoiceTotals(inv: Pick<CustomerInvoice, "lineItems" | "taxCents" | "retentionPercent">): InvoiceTotals {
  const subtotalCents = inv.lineItems.reduce((s, l) => s + l.amountCents, 0);
  const totalCents = subtotalCents + inv.taxCents;
  const pct = Math.min(Math.max(inv.retentionPercent || 0, 0), 100);
  const retentionCents = Math.round((subtotalCents * pct) / 100);
  return { subtotalCents, taxCents: inv.taxCents, totalCents, retentionCents, amountDueCents: totalCents - retentionCents };
}

export function invoiceLabel(number: number): string {
  return `#${number}`;
}

export type TimelineStep = { key: string; label: string; at: string | null; detail?: string | null; done: boolean };

/** Created → Sent → Viewed → Paid, like a delivery tracker. */
export function invoiceTimeline(inv: CustomerInvoice): TimelineStep[] {
  if (inv.status === "void") {
    return [
      { key: "created", label: "Invoice created", at: inv.createdAt, done: true },
      { key: "void", label: "Invoice voided", at: inv.voidedAt, done: true },
    ];
  }
  return [
    { key: "created", label: "Invoice created", at: inv.createdAt, done: true },
    { key: "sent", label: "Invoice sent", at: inv.sentAt, detail: inv.sentTo, done: !!inv.sentAt },
    { key: "viewed", label: "Client viewed it", at: inv.viewedAt, done: !!inv.viewedAt },
    { key: "paid", label: "Paid", at: inv.paidAt, done: inv.status === "paid" },
  ];
}

/** Display status, including "Overdue" for sent invoices past their due date. */
export function displayStatus(inv: Pick<CustomerInvoice, "status" | "dueDate">, today: string): {
  label: string;
  tone: "neutral" | "primary" | "success" | "danger";
} {
  if (inv.status === "draft") return { label: "Draft", tone: "neutral" };
  if (inv.status === "paid") return { label: "Paid", tone: "success" };
  if (inv.status === "void") return { label: "Void", tone: "neutral" };
  if (inv.dueDate && inv.dueDate < today) return { label: "Overdue", tone: "danger" };
  return { label: "Sent", tone: "primary" };
}

export function isValidEmail(s: string | null | undefined): boolean {
  return !!s && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
}
