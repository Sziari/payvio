import Link from "next/link";
import { invoiceLabel, invoiceTotals, type CustomerInvoice } from "@/lib/customer-invoices";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { Table, Td, Th } from "@/components/ui";
import { CustomerInvoiceBadge } from "./invoice-badge";

/** List of customer invoices; used on a job's Invoices tab and on the Billing page. */
export function CustomerInvoiceTable({
  invoices,
  jobNames,
}: {
  invoices: CustomerInvoice[];
  jobNames?: Map<string, string>;
}) {
  return (
    <Table>
      <thead>
        <tr>
          <Th>Invoice</Th>
          {jobNames && <Th className="hidden md:table-cell">Job</Th>}
          <Th className="hidden sm:table-cell">Client</Th>
          <Th className="hidden sm:table-cell">Due</Th>
          <Th>Status</Th>
          <Th className="text-right">Amount due</Th>
        </tr>
      </thead>
      <tbody>
        {invoices.map((inv) => (
          <tr key={inv.id} className="hover:bg-surface-2/60">
            <Td>
              <Link href={`/jobs/${inv.jobId}/invoices/${inv.id}`} className="font-semibold hover:underline">
                {invoiceLabel(inv.number)}
              </Link>
              <span className="block text-xs text-muted">{formatDate(inv.issueDate)}</span>
            </Td>
            {jobNames && <Td className="hidden md:table-cell">{(inv.jobId && jobNames.get(inv.jobId)) ?? "-"}</Td>}
            <Td className="hidden sm:table-cell">{inv.billToName ?? "-"}</Td>
            <Td className="hidden whitespace-nowrap sm:table-cell">{formatDate(inv.dueDate)}</Td>
            <Td>
              <CustomerInvoiceBadge invoice={inv} />
            </Td>
            <Td className="tabular text-right font-medium">{formatMoney(invoiceTotals(inv).amountDueCents)}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
