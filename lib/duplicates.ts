import type { Invoice } from "@/lib/types";
import { daysBetween } from "@/lib/dates";
import { normalizeText } from "@/lib/utils";

// Finds supplier invoices that were probably entered twice, so nobody pays the same bill twice.

function normNumber(n: string | null | undefined) {
  return (n ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^0+/, "");
}

/** True when two invoice numbers differ by at most one character (a misread 1/l or 0/O, a dropped digit). */
function nearlySame(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

export type DuplicateReason = "same-number" | "same-amount-date";
export type DuplicateMatch = { id: string; reason: DuplicateReason };

type Inv = Pick<Invoice, "id" | "vendorId" | "vendorName" | "invoiceNumber" | "totalCents" | "invoiceDate" | "createdAt"> &
  Partial<Pick<Invoice, "duplicateClearedAt">>;

/**
 * An earlier invoice this one looks like a copy of, or null. Only the NEWER copy is flagged.
 * Same supplier and either: the same invoice number (ignoring spaces, dashes, leading zeros),
 * or the same total within 3 days where the invoice numbers are missing or differ by one character.
 * An invoice someone marked "Not a duplicate" is never flagged again.
 */
export function findDuplicate(inv: Inv, all: Inv[]): DuplicateMatch | null {
  if (inv.duplicateClearedAt) return null;
  const vendor = normalizeText(inv.vendorName);
  if (!inv.vendorId && !vendor) return null;
  const num = normNumber(inv.invoiceNumber);
  const earlier = (o: Inv) => o.createdAt < inv.createdAt || (o.createdAt === inv.createdAt && o.id < inv.id);
  const sameVendor = (o: Inv) => (!!inv.vendorId && o.vendorId === inv.vendorId) || (!!vendor && normalizeText(o.vendorName) === vendor);
  const others = all.filter((o) => o.id !== inv.id && earlier(o) && sameVendor(o));

  const byNumber = num ? others.find((o) => normNumber(o.invoiceNumber) === num) : undefined;
  if (byNumber) return { id: byNumber.id, reason: "same-number" };

  const byAmount = others.find((o) => {
    if (!inv.totalCents || o.totalCents !== inv.totalCents || !inv.invoiceDate || !o.invoiceDate) return false;
    if (Math.abs(daysBetween(o.invoiceDate, inv.invoiceDate)) > 3) return false;
    const other = normNumber(o.invoiceNumber);
    return !num || !other || nearlySame(num, other);
  });
  return byAmount ? { id: byAmount.id, reason: "same-amount-date" } : null;
}

export function duplicateReasonText(reason: DuplicateReason): string {
  return reason === "same-number" ? "same supplier and invoice number" : "same supplier, same amount and nearly the same date";
}
