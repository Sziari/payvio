// Where a job's contract money stands, worked out from its invoices each time it's shown.
import { invoiceTotals, type CustomerInvoice } from "@/lib/customer-invoices";

export type ContractStatus = {
  totalCents: number;
  paidCents: number; // work on invoices the client has paid
  processingCents: number; // sent, not yet due
  unpaidCents: number; // sent and past due
  balanceCents: number; // not billed yet
};

export function contractStatus(totalCents: number, invoices: Pick<CustomerInvoice, "status" | "dueDate" | "lineItems" | "taxCents" | "retentionPercent">[], today: string): ContractStatus {
  let paidCents = 0;
  let processingCents = 0;
  let unpaidCents = 0;
  for (const i of invoices) {
    const work = invoiceTotals(i).subtotalCents;
    if (i.status === "paid") paidCents += work;
    else if (i.status === "sent") {
      if (i.dueDate && i.dueDate < today) unpaidCents += work;
      else processingCents += work;
    }
  }
  return { totalCents, paidCents, processingCents, unpaidCents, balanceCents: totalCents - paidCents - processingCents - unpaidCents };
}
