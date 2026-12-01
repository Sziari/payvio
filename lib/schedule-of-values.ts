// A job's schedule of values (SOV): the contract split into lines that invoices bill against.
import { billedByLine, lineKey, scheduledValue, type CustomerInvoice, type CustomerLineItem } from "@/lib/customer-invoices";
import type { Job } from "@/lib/types";

export type SovLine = {
  key: string;
  description: string;
  scheduledValueCents: number;
  changeOrder?: boolean;
  retentionPercent?: number | null; // blank = the invoice's retention %; 0 = none on this line
};

export const sovTotal = (lines: SovLine[]) => lines.reduce((t, l) => t + l.scheduledValueCents, 0);

/**
 * The lines a new invoice starts from: the latest invoice's lines (so older lines keep matching),
 * plus any lines added to the job since, with values and names from the job.
 */
export function startingLines(jobSov: SovLine[], latest: CustomerLineItem[] | null): SovLine[] {
  const fromInvoice = (latest ?? []).map((l) => {
    const onJob = jobSov.find((s) => s.key === lineKey(l) || s.key === l.key);
    return {
      key: l.key ?? "",
      description: onJob?.description ?? l.description,
      scheduledValueCents: onJob?.scheduledValueCents ?? scheduledValue(l),
      retentionPercent: onJob ? (onJob.retentionPercent ?? null) : (l.retentionPercent ?? null),
    };
  });
  const seen = new Set((latest ?? []).map(lineKey));
  return [...fromInvoice, ...jobSov.filter((s) => !seen.has(s.key))];
}

/** After an invoice is saved, its lines become the job's SOV (new lines added, names and values updated). */
export function mergeIntoSov(jobSov: SovLine[], lines: CustomerLineItem[]): SovLine[] {
  const out = [...jobSov];
  for (const l of lines) {
    const key = lineKey(l);
    const i = out.findIndex((s) => s.key === key);
    const line = { key, description: l.description, scheduledValueCents: scheduledValue(l), retentionPercent: l.retentionPercent ?? null };
    if (i >= 0) out[i] = { ...out[i], ...line };
    else out.push(line);
  }
  return out;
}

/** Original contract (lines that aren't change orders) and approved change orders. */
export function contractSplit(lines: SovLine[]): { originalCents: number; changeOrdersCents: number } {
  const changeOrdersCents = lines.filter((l) => l.changeOrder).reduce((t, l) => t + l.scheduledValueCents, 0);
  return { originalCents: sovTotal(lines) - changeOrdersCents, changeOrdersCents };
}

type InvoiceLike = Pick<CustomerInvoice, "jobId" | "number" | "status" | "lineItems">;

/**
 * A job's current schedule of values and what's been billed on each line (sent and paid invoices).
 * Jobs set up before schedules of values existed take theirs from their latest invoice.
 */
export function jobSchedule(job: Pick<Job, "id" | "scheduleOfValues">, invoices: InvoiceLike[]): { lines: SovLine[]; billed: Record<string, number> } {
  const mine = invoices.filter((i) => i.jobId === job.id);
  const billed = billedByLine(mine.filter((i) => i.status === "sent" || i.status === "paid"));
  const latest = mine.filter((i) => i.status !== "void").sort((a, b) => b.number - a.number)[0];
  const lines = startingLines(job.scheduleOfValues ?? [], latest?.lineItems ?? null).map((l) => ({
    ...l,
    key: l.key || lineKey(l),
    changeOrder: (job.scheduleOfValues ?? []).find((s) => s.key === (l.key || lineKey(l)))?.changeOrder ?? l.changeOrder,
  }));
  return { lines, billed };
}

/** Add an approved change order's lines to the schedule of values (once). */
export function withChangeOrder(lines: SovLine[], entries: SovLine[]): SovLine[] {
  return [...lines, ...entries.filter((e) => !lines.some((l) => l.key === e.key))];
}
