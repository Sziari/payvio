import { Badge } from "@/components/ui";
import { displayStatus, type CustomerInvoice } from "@/lib/customer-invoices";
import { todayISO } from "@/lib/dates";

export function CustomerInvoiceBadge({ invoice }: { invoice: Pick<CustomerInvoice, "status" | "dueDate" | "onlinePaymentStatus" | "viewedAt"> }) {
  const s = displayStatus(invoice, todayISO());
  return (
    <Badge tone={s.tone} className="uppercase tracking-wide">
      {s.label}
    </Badge>
  );
}
