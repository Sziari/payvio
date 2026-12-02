// Customer invoices (billing GCs / clients). Pure helpers, safe to unit-test and use in the browser.

/**
 * One line of a job's schedule of values (progress billing).
 * The same line (same key) appears on every invoice for the job; each invoice bills part of it.
 */
export type CustomerLineItem = {
  key?: string; // stable id for the line across a job's invoices
  description: string;
  scheduledValueCents?: number; // contract value of this line
  amountCents: number; // billed on this invoice ("completed this period")
  retentionPercent?: number | null; // this line's retention; missing = the invoice's retention %
  // Older simple invoices only:
  quantity?: number;
  unitPriceCents?: number;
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
  // Online payment (Stripe). Bank transfers show "processing" for a few days before they succeed.
  onlinePaymentStatus?: "processing" | "succeeded" | "failed" | null;
  onlinePaymentMethod?: string | null; // "us_bank_account" or "card"
  onlinePaymentAt?: string | null;
  onlinePaymentError?: string | null;
  // Tracking
  sentMethod?: "payvio_email" | "own_email" | "client_portal" | "other" | null;
  viewCount?: number;
  lastViewedAt?: string | null;
  paidMethod?: "recorded" | "online" | "bank_match" | null;
  paidBankTxnId?: string | null;
  // The client said they'll pay through their own AP system
  clientPayDate?: string | null;
  clientPayReference?: string | null;
  clientPayPlannedAt?: string | null;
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

const clampPct = (p: number | null | undefined) => Math.min(Math.max(Number(p) || 0, 0), 100);

/** A line's retention %: its own if set, otherwise the invoice's. */
export function lineRetentionPercent(l: Pick<CustomerLineItem, "retentionPercent">, invoicePercent: number): number {
  return clampPct(l.retentionPercent ?? invoicePercent);
}

/** Retention is held on the work (line by line), not on tax. */
export function invoiceTotals(inv: Pick<CustomerInvoice, "lineItems" | "taxCents" | "retentionPercent">): InvoiceTotals {
  const subtotalCents = inv.lineItems.reduce((s, l) => s + l.amountCents, 0);
  const totalCents = subtotalCents + inv.taxCents;
  const retentionCents = Math.round(
    inv.lineItems.reduce((s, l) => s + (l.amountCents * lineRetentionPercent(l, inv.retentionPercent)) / 100, 0),
  );
  return { subtotalCents, taxCents: inv.taxCents, totalCents, retentionCents, amountDueCents: totalCents - retentionCents };
}

/** Key used to match a line across invoices (older lines without a key match by description). */
export function lineKey(l: Pick<CustomerLineItem, "key" | "description">): string {
  return l.key || `d:${l.description.trim().toLowerCase()}`;
}

/** A line's contract value. Older simple lines had none, so their amount is the whole line. */
export function scheduledValue(l: CustomerLineItem): number {
  return l.scheduledValueCents ?? l.amountCents;
}

/** Invoices that count as "previously billed" for this one: same job, earlier number, sent or paid. */
export function earlierInvoices<T extends Pick<CustomerInvoice, "id" | "jobId" | "number" | "status">>(
  inv: Pick<CustomerInvoice, "id" | "jobId" | "number">,
  all: T[],
): T[] {
  return all.filter((o) => o.id !== inv.id && !!inv.jobId && o.jobId === inv.jobId && o.number < inv.number && (o.status === "sent" || o.status === "paid"));
}

/** Total billed per line key on the given invoices. */
export function billedByLine(invoices: Pick<CustomerInvoice, "lineItems">[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of invoices) for (const l of i.lineItems) out[lineKey(l)] = (out[lineKey(l)] ?? 0) + l.amountCents;
  return out;
}

export type ProgressRow = {
  description: string;
  scheduledCents: number;
  previousCents: number;
  thisPeriodCents: number;
  toDateCents: number;
  percent: number; // 0-100, whole number
  balanceCents: number;
};

export type Progress = { rows: ProgressRow[]; totals: ProgressRow };

const pct = (done: number, of: number) => (of > 0 ? Math.round((done / of) * 100) : 0);

/** The schedule-of-values table: scheduled, previously completed, this period, to date, %, balance to finish. */
export function progressTable(inv: Pick<CustomerInvoice, "lineItems">, previous: Record<string, number>): Progress {
  const rows = inv.lineItems.map((l) => {
    const scheduledCents = scheduledValue(l);
    const previousCents = previous[lineKey(l)] ?? 0;
    const toDateCents = previousCents + l.amountCents;
    return {
      description: l.description,
      scheduledCents,
      previousCents,
      thisPeriodCents: l.amountCents,
      toDateCents,
      percent: pct(toDateCents, scheduledCents),
      balanceCents: scheduledCents - toDateCents,
    };
  });
  const sum = (k: keyof ProgressRow) => rows.reduce((t, r) => t + (r[k] as number), 0);
  const scheduledCents = sum("scheduledCents");
  const toDateCents = sum("toDateCents");
  return {
    rows,
    totals: {
      description: "Contract totals",
      scheduledCents,
      previousCents: sum("previousCents"),
      thisPeriodCents: sum("thisPeriodCents"),
      toDateCents,
      percent: pct(toDateCents, scheduledCents),
      balanceCents: scheduledCents - toDateCents,
    },
  };
}

/** Summary box under the table, top to bottom. The last row is the balance due. */
export function invoiceSummary(
  inv: Pick<CustomerInvoice, "lineItems" | "taxCents" | "retentionPercent" | "status" | "paidAmountCents">,
  progress: Progress,
): { label: string; cents: number; negative?: boolean }[] {
  const t = invoiceTotals(inv);
  const paid = inv.status === "paid" ? (inv.paidAmountCents ?? t.amountDueCents) : 0;
  return [
    { label: "Completed to date", cents: progress.totals.toDateCents },
    ...(progress.totals.previousCents ? [{ label: "Less previously billed", cents: progress.totals.previousCents, negative: true }] : []),
    ...(t.retentionCents ? [{ label: `Less retention${retentionLabel(inv)}`, cents: t.retentionCents, negative: true }] : []),
    ...(t.taxCents ? [{ label: "Tax", cents: t.taxCents }] : []),
    { label: "Invoice total", cents: t.amountDueCents },
    ...(paid ? [{ label: "Payment", cents: paid, negative: true }] : []),
    { label: "Balance due", cents: t.amountDueCents - paid },
  ];
}

/** " (10%)" when every billed line holds the same retention, otherwise "" (rates differ by line). */
export function retentionLabel(inv: Pick<CustomerInvoice, "lineItems" | "retentionPercent">): string {
  const rates = new Set(inv.lineItems.filter((l) => l.amountCents !== 0).map((l) => lineRetentionPercent(l, inv.retentionPercent)));
  return rates.size === 1 ? ` (${[...rates][0]}%)` : "";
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
    {
      key: "sent",
      label: "Invoice sent",
      at: inv.sentAt,
      detail:
        inv.sentMethod === "client_portal"
          ? `Submitted through ${inv.sentTo ?? "the client's portal"}`
          : [
              inv.sentTo ? `To ${inv.sentTo}` : null,
              inv.sentMethod === "payvio_email" ? "emailed by Payvio" : inv.sentMethod === "own_email" ? "from your email" : inv.sentMethod === "other" ? "marked sent by hand" : null,
            ]
              .filter(Boolean)
              .join(", "),
      done: !!inv.sentAt,
    },
    {
      key: "viewed",
      label: "Client viewed it",
      at: inv.viewedAt,
      detail:
        inv.viewCount && inv.viewCount > 1
          ? `Opened ${inv.viewCount} times${inv.lastViewedAt ? `, last ${new Date(inv.lastViewedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" })}` : ""}`
          : null,
      done: !!inv.viewedAt,
    },
    ...(inv.clientPayDate && inv.status !== "paid"
      ? [
          {
            key: "planned",
            label: `Client will pay through their AP system`,
            at: inv.clientPayPlannedAt ?? null,
            detail: `Expected ${inv.clientPayDate}${inv.clientPayReference ? `, ref ${inv.clientPayReference}` : ""}`,
            done: true,
          },
        ]
      : []),
    ...(inv.onlinePaymentStatus && inv.onlinePaymentStatus !== "succeeded"
      ? [
          {
            key: "paying",
            label: inv.onlinePaymentStatus === "failed" ? "Online payment failed" : "Client started an online payment",
            at: inv.onlinePaymentAt ?? null,
            detail: inv.onlinePaymentStatus === "failed" ? inv.onlinePaymentError : inv.onlinePaymentMethod === "us_bank_account" ? "Bank transfer, clearing (about 4 business days)" : null,
            done: true,
          },
        ]
      : []),
    {
      key: "paid",
      label: inv.onlinePaymentStatus === "succeeded" ? "Paid online" : "Paid",
      at: inv.paidAt,
      detail:
        inv.onlinePaymentStatus === "succeeded"
          ? inv.onlinePaymentMethod === "card"
            ? "By card"
            : inv.onlinePaymentMethod === "us_bank_account"
              ? "By bank transfer"
              : null
          : inv.paidMethod === "bank_match"
            ? "Matched to a deposit in your bank"
            : inv.paidMethod === "recorded"
              ? "Recorded by hand"
              : null,
      done: inv.status === "paid",
    },
  ];
}

/** Display status, including "Overdue" for sent invoices past their due date. */
export function displayStatus(inv: Pick<CustomerInvoice, "status" | "dueDate"> & Partial<Pick<CustomerInvoice, "onlinePaymentStatus" | "viewedAt">>, today: string): {
  label: string;
  tone: "neutral" | "primary" | "success" | "danger";
} {
  if (inv.status === "draft") return { label: "Draft", tone: "neutral" };
  if (inv.status === "paid") return { label: "Paid", tone: "success" };
  if (inv.status === "void") return { label: "Void", tone: "neutral" };
  if (inv.onlinePaymentStatus === "processing") return { label: "Payment processing", tone: "primary" };
  if (inv.dueDate && inv.dueDate < today) return { label: inv.viewedAt ? "Overdue, viewed" : "Overdue", tone: "danger" };
  return { label: inv.viewedAt ? "Viewed" : "Sent", tone: "primary" };
}

export function isValidEmail(s: string | null | undefined): boolean {
  return !!s && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
}
