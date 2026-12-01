// Spots client payments in the bank feed: a deposit that matches an open invoice. Pure, unit-tested.
import { daysBetween } from "@/lib/dates";
import { invoiceTotals, type CustomerInvoice } from "@/lib/customer-invoices";
import { normalizeText } from "@/lib/utils";
import type { BankTransaction } from "@/lib/types";

export type PaymentMatch = { invoiceId: string; txn: BankTransaction; amountCents: number; nameMatch: boolean };

/**
 * For each sent, unpaid invoice: a bank deposit (Plaid: negative amount = money in) for the amount due
 * (or the full total, if retention was paid too), on or after the day it was sent, not already used.
 * A deposit whose description contains the client's name wins over one that doesn't. Each deposit matches once.
 */
export function matchDeposits(invoices: CustomerInvoice[], txns: BankTransaction[], usedTxnIds: Set<string> = new Set()): PaymentMatch[] {
  const deposits = txns.filter((t) => t.amountCents < 0 && !t.pending && !usedTxnIds.has(t.id));
  const taken = new Set<string>();
  const out: PaymentMatch[] = [];
  const open = invoices.filter((i) => i.status === "sent").sort((a, b) => (a.sentAt ?? "").localeCompare(b.sentAt ?? ""));
  for (const inv of open) {
    const t = invoiceTotals(inv);
    const amounts = new Set([t.amountDueCents, t.totalCents]);
    const sent = (inv.sentAt ?? inv.issueDate).slice(0, 10);
    const client = normalizeText(inv.billToName).split(" ").filter((w) => w.length > 2);
    const candidates = deposits
      .filter((d) => !taken.has(d.id) && amounts.has(-d.amountCents) && daysBetween(sent, d.date) >= -1)
      .map((d) => ({ d, nameMatch: client.length > 0 && client.some((w) => normalizeText(d.name).includes(w)) }))
      .sort((a, b) => Number(b.nameMatch) - Number(a.nameMatch) || a.d.date.localeCompare(b.d.date));
    const best = candidates[0];
    if (best) {
      taken.add(best.d.id);
      out.push({ invoiceId: inv.id, txn: best.d, amountCents: -best.d.amountCents, nameMatch: best.nameMatch });
    }
  }
  return out;
}
