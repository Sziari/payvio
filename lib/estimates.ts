// Estimates: priced proposals sent to a client before (or at the start of) a job. Pure helpers.

export type EstimateStatus = "draft" | "sent" | "accepted" | "declined" | "void";

/**
 * A row of the estimate. "item": cost x qty + markup. "group": a heading that the items below it belong to.
 * "fee": a percent of everything above it (for example insurance or bond).
 */
export type EstimateRow =
  | { type: "item"; description: string; unitCostCents: number; quantity: number; unit: string | null; markupPercent: number }
  | { type: "group"; description: string }
  | { type: "fee"; description: string; percent: number };

/** One payment: a share of the estimate total, due at a milestone. */
export type PaymentStep = { description: string; percent: number };

/** What the client sees. Missing keys use the defaults below. */
export type EstimateFormat = {
  quantity: boolean; // Qty and unit columns
  total: boolean; // Amount column
  markup: boolean; // Markup % column (under Total)
  unitPrice: boolean; // Unit price with markup (under Total)
  groupPricing: boolean; // subtotal on each group heading (under Total)
  paymentSchedule: boolean;
  zeroItems: boolean; // lines that come to $0
};

export const defaultEstimateFormat: EstimateFormat = {
  quantity: true,
  total: true,
  markup: false,
  unitPrice: true,
  groupPricing: true,
  paymentSchedule: true,
  zeroItems: true,
};

export const estimateFormat = (f: Partial<EstimateFormat> | null | undefined): EstimateFormat => ({ ...defaultEstimateFormat, ...(f ?? {}) });

export type EstimateFile = { name: string; path: string; mime: string; size: number };

export type Estimate = {
  id: string;
  jobId: string;
  number: number;
  name: string;
  status: EstimateStatus;
  rows: EstimateRow[];
  paymentSchedule: PaymentStep[] | null; // null = no payment schedule
  summary: string | null; // add-on: project summary
  terms: string | null; // add-on: terms and conditions
  coverPage: boolean; // add-on
  requireSignature: boolean; // add-on: e-signature
  expiresOn: string | null; // add-on
  files: EstimateFile[]; // add-on: additional files
  format: Partial<EstimateFormat>; // how the client sees it
  amountCents: number;
  publicToken: string;
  sentAt: string | null;
  sentTo: string | null;
  viewedAt: string | null;
  acceptedAt: string | null;
  acceptedByName: string | null;
  declinedAt: string | null;
  declineReason: string | null;
  createdAt: string;
};

export const estimateLabel = (n: number) => `#${n}`;

export type PricedRow = EstimateRow & { costCents: number; totalCents: number };

/** Cost and total of every row; fees are a % of everything above them (no markup on fees). */
export function priceRows(rows: EstimateRow[]): PricedRow[] {
  let runningTotal = 0;
  return rows.map((r) => {
    if (r.type === "item") {
      const costCents = Math.round(r.unitCostCents * r.quantity);
      const totalCents = Math.round(costCents * (1 + r.markupPercent / 100));
      runningTotal += totalCents;
      return { ...r, costCents, totalCents };
    }
    if (r.type === "fee") {
      const totalCents = Math.round((runningTotal * r.percent) / 100);
      runningTotal += totalCents;
      return { ...r, costCents: totalCents, totalCents };
    }
    return { ...r, costCents: 0, totalCents: 0 };
  });
}

export function estimateTotals(rows: EstimateRow[]): { costCents: number; totalCents: number; marginPercent: number | null } {
  const priced = priceRows(rows);
  const costCents = priced.reduce((t, r) => t + r.costCents, 0);
  const totalCents = priced.reduce((t, r) => t + r.totalCents, 0);
  return { costCents, totalCents, marginPercent: totalCents !== 0 ? Math.round(((totalCents - costCents) / totalCents) * 1000) / 10 : null };
}

/** Group subtotals, for the client's view: each group heading with the total of the items under it. */
export function groupTotals(rows: EstimateRow[]): { description: string; totalCents: number }[] {
  const out: { description: string; totalCents: number }[] = [];
  for (const r of priceRows(rows)) {
    if (r.type === "group") out.push({ description: r.description, totalCents: 0 });
    else if (out.length && r.type === "item") out[out.length - 1].totalCents += r.totalCents;
  }
  return out;
}

/** Payment schedule in dollars; the last step takes any rounding difference so they add up exactly. */
export function paymentAmounts(steps: PaymentStep[], totalCents: number): { description: string; percent: number; amountCents: number }[] {
  let used = 0;
  return steps.map((s, i) => {
    const amountCents = i === steps.length - 1 ? totalCents - used : Math.round((totalCents * s.percent) / 100);
    used += amountCents;
    return { ...s, amountCents };
  });
}

/**
 * The schedule of values an accepted estimate gives the job: the payment schedule if there is one,
 * otherwise one line per group (or per item when there are no groups). Fees go on their own lines.
 */
export function estimateToSov(est: Pick<Estimate, "id" | "rows" | "paymentSchedule">) {
  const total = estimateTotals(est.rows).totalCents;
  const key = (i: number) => `est-${est.id}-${i + 1}`;
  if (est.paymentSchedule?.length)
    return paymentAmounts(est.paymentSchedule, total).map((p, i) => ({ key: key(i), description: p.description, scheduledValueCents: p.amountCents }));
  const priced = priceRows(est.rows);
  const lines: { description: string; scheduledValueCents: number }[] = [];
  const hasGroups = priced.some((r) => r.type === "group");
  for (const r of priced) {
    if (r.type === "group") lines.push({ description: r.description, scheduledValueCents: 0 });
    else if (r.type === "fee" || !hasGroups) lines.push({ description: r.description, scheduledValueCents: r.totalCents });
    else if (lines.length) lines[lines.length - 1].scheduledValueCents += r.totalCents;
    else lines.push({ description: r.description, scheduledValueCents: r.totalCents });
  }
  return lines.filter((l) => l.scheduledValueCents !== 0).map((l, i) => ({ key: key(i), ...l }));
}

export function estimateStatus(e: Pick<Estimate, "status" | "expiresOn">, today: string): { label: string; tone: "neutral" | "primary" | "success" | "danger" } {
  if (e.status === "draft") return { label: "Draft", tone: "neutral" };
  if (e.status === "accepted") return { label: "Accepted", tone: "success" };
  if (e.status === "declined") return { label: "Declined", tone: "danger" };
  if (e.status === "void") return { label: "Void", tone: "neutral" };
  if (e.expiresOn && e.expiresOn < today) return { label: "Expired", tone: "danger" };
  return { label: "Waiting for client", tone: "primary" };
}
