// Change orders: extra work priced and sent to the client for approval. Pure helpers.

export type ChangeOrderStatus = "draft" | "sent" | "approved" | "declined" | "void";

/** One priced line: cost x quantity, plus markup. */
export type ChangeOrderLine = {
  description: string;
  unitCostCents: number;
  quantity: number;
  unit: string | null;
  markupPercent: number;
};

/** What gets added to the prime contract (schedule of values) when the client approves. */
export type ChangeOrderSovLine = { description: string; amountCents: number };

export type ChangeOrder = {
  id: string;
  jobId: string;
  number: number;
  status: ChangeOrderStatus;
  title: string;
  description: string | null;
  lineItems: ChangeOrderLine[];
  sovLines: ChangeOrderSovLine[];
  amountCents: number; // change order total with markup; negative for a credit
  daysAdded: number | null; // schedule impact
  publicToken: string;
  sentAt: string | null;
  sentTo: string | null;
  viewedAt: string | null;
  approvedAt: string | null;
  approvedByName: string | null;
  declinedAt: string | null;
  declineReason: string | null;
  createdAt: string;
};

export const changeOrderLabel = (n: number) => `CO-${n}`;


export function changeOrderStatus(co: Pick<ChangeOrder, "status">): { label: string; tone: "neutral" | "primary" | "success" | "danger" } {
  switch (co.status) {
    case "draft":
      return { label: "Draft", tone: "neutral" };
    case "sent":
      return { label: "Waiting for approval", tone: "primary" };
    case "approved":
      return { label: "Approved", tone: "success" };
    case "declined":
      return { label: "Declined", tone: "danger" };
    default:
      return { label: "Void", tone: "neutral" };
  }
}

export const lineCost = (l: ChangeOrderLine) => Math.round(l.unitCostCents * l.quantity);
export const lineTotal = (l: ChangeOrderLine) => Math.round(lineCost(l) * (1 + l.markupPercent / 100));

/** Cost, total (with markup) and profit margin (% of the total). */
export function changeOrderTotals(lines: ChangeOrderLine[]): { costCents: number; totalCents: number; marginPercent: number | null } {
  const costCents = lines.reduce((t, l) => t + lineCost(l), 0);
  const totalCents = lines.reduce((t, l) => t + lineTotal(l), 0);
  return { costCents, totalCents, marginPercent: totalCents !== 0 ? Math.round(((totalCents - costCents) / totalCents) * 1000) / 10 : null };
}

/** The schedule-of-values lines an approved change order adds to the job (one per "add to prime contract" line). */
export function changeOrderSovEntries(co: Pick<ChangeOrder, "id" | "number" | "title" | "sovLines" | "amountCents">) {
  const lines = co.sovLines.length ? co.sovLines : [{ description: co.title, amountCents: co.amountCents }];
  return lines.map((l, i) => ({
    key: `co-${co.id}-${i + 1}`,
    description: `${changeOrderLabel(co.number)}: ${l.description}`,
    scheduledValueCents: l.amountCents,
    changeOrder: true as const,
  }));
}
