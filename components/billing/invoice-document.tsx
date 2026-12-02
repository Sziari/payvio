import { invoiceLabel, invoiceSummary, progressTable, type CustomerInvoice } from "@/lib/customer-invoices";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { businessLines } from "@/lib/invoices/business-lines";
import { cn } from "@/lib/utils";
import type { Company, Job } from "@/lib/types";

const dash = (cents: number) => (cents ? formatMoney(cents) : "-");

/** The invoice as the client sees it: header, bill-to/project/dates, schedule of values, memo and totals. */
export function InvoiceDocument({
  inv,
  company,
  job,
  previous,
  logoSrc,
}: {
  inv: CustomerInvoice;
  company: Company;
  job: Job | null;
  previous: Record<string, number>;
  logoSrc: string | null;
}) {
  const progress = progressTable(inv, previous);
  const summary = invoiceSummary(inv, progress);
  const balance = summary[summary.length - 1];
  const stamp = inv.status === "paid" ? "PAID" : inv.status === "void" ? "VOID" : null;

  return (
    <div className="relative overflow-hidden bg-white p-6 text-[13px] text-[#18202f] sm:p-10">
      {stamp && (
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute left-1/2 top-[45%] -translate-x-1/2 -translate-y-1/2 -rotate-[35deg] select-none text-[7rem] font-black tracking-widest sm:text-[9rem]",
            stamp === "PAID" ? "text-emerald-500/25" : "text-slate-400/25",
          )}
        >
          {stamp}
        </span>
      )}

      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="text-3xl font-extrabold tracking-tight">Invoice {invoiceLabel(inv.number)}</p>
          <p className="mt-2 font-bold">{company.name}</p>
          {businessLines(company).map((l) => (
            <p key={l} className="leading-snug">{l}</p>
          ))}
        </div>
        {logoSrc && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoSrc} alt={company.name} className="max-h-28 max-w-[200px] shrink-0 object-contain" />
        )}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y-2 border-[#18202f] py-4 sm:grid-cols-[1fr_1fr_0.5fr_0.5fr]">
        <div>
          <p className="text-xs font-semibold">Invoice to</p>
          <p className="mt-1 text-base font-bold">{inv.billToName}</p>
          {inv.billToAddress && <p className="whitespace-pre-line text-xs leading-relaxed">{inv.billToAddress}</p>}
          {inv.poNumber && <p className="text-xs">PO / Contract {inv.poNumber}</p>}
        </div>
        <div>
          <p className="text-xs font-semibold">Project</p>
          <p className="mt-1 text-base font-bold">{job?.name ?? "-"}</p>
          {job && (job.address || job.city) && (
            <p className="text-xs leading-relaxed">{[job.address, job.city].filter(Boolean).join(", ")}</p>
          )}
          {job?.jobNumber && <p className="text-xs">Job #{job.jobNumber}</p>}
        </div>
        <div>
          <p className="text-xs font-semibold">Due</p>
          <p className="mt-1 text-base font-bold">{inv.dueDate ? formatDate(inv.dueDate, "numeric") : "On receipt"}</p>
        </div>
        <div>
          <p className="text-xs font-semibold">Issued</p>
          <p className="mt-1 text-base font-bold">{formatDate(inv.issueDate, "numeric")}</p>
        </div>
      </div>

      <div className="mt-6 overflow-x-auto">
        <table className="tabular w-full min-w-[680px] text-xs">
          <thead>
            <tr className="border-b-2 border-[#18202f] text-right font-semibold [&>th]:pb-2.5 [&>th]:pl-4 [&>th]:font-semibold">
              <th className="!pl-0 text-left">Description</th>
              <th>Scheduled value</th>
              <th>Prev. completed</th>
              <th>Completed this period</th>
              <th>Completed to date</th>
              <th>%</th>
              <th>Balance to finish</th>
            </tr>
          </thead>
          <tbody>
            {progress.rows.map((r, i) => (
              <tr key={i} className="border-b border-[#18202f]/80 text-right [&>td]:py-2.5 [&>td]:pl-4">
                <td className="!pl-0 pr-3 text-left">{r.description}</td>
                <td>{formatMoney(r.scheduledCents)}</td>
                <td>{dash(r.previousCents)}</td>
                <td className="font-bold">{dash(r.thisPeriodCents)}</td>
                <td>{dash(r.toDateCents)}</td>
                <td>{r.percent}%</td>
                <td>{formatMoney(r.balanceCents)}</td>
              </tr>
            ))}
            <tr className="border-t-[3px] border-[#18202f] text-right font-semibold [&>td]:py-3 [&>td]:pl-4">
              <td className="!pl-0 text-left">Contract totals</td>
              <td>{formatMoney(progress.totals.scheduledCents)}</td>
              <td>{dash(progress.totals.previousCents)}</td>
              <td className="font-bold">{dash(progress.totals.thisPeriodCents)}</td>
              <td>{dash(progress.totals.toDateCents)}</td>
              <td>{progress.totals.percent}%</td>
              <td>{formatMoney(progress.totals.balanceCents)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-10 grid gap-8 sm:grid-cols-[1fr_minmax(0,380px)]">
        <div className="space-y-6">
          {inv.notes && (
            <div>
              <p className="text-sm font-semibold">Memo</p>
              <p className="mt-3 whitespace-pre-line text-sm">{inv.notes}</p>
            </div>
          )}
          {(company.paymentInstructions || company.paymentPortalUrl) && (
            <div>
              <p className="text-sm font-semibold">How to pay</p>
              {company.paymentInstructions && <p className="mt-2 whitespace-pre-line text-sm">{company.paymentInstructions}</p>}
              {company.paymentPortalUrl && (
                <p className="mt-1 text-sm">
                  {company.paymentPortalLabel || "Pay online"}:{" "}
                  <a href={company.paymentPortalUrl} target="_blank" rel="noopener noreferrer" className="break-all underline">
                    {company.paymentPortalUrl}
                  </a>
                </p>
              )}
            </div>
          )}
        </div>
        <dl className="tabular space-y-2 text-sm">
          {summary.slice(0, -1).map((r) => (
            <div key={r.label} className="flex justify-between gap-4 font-semibold">
              <dt>{r.label}</dt>
              <dd className="text-base font-bold">{r.negative ? "-" : ""}{formatMoney(r.cents)}</dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-4 border-t border-[#18202f] pt-4 font-semibold">
            <dt>{balance.label}</dt>
            <dd className="text-2xl font-extrabold">{formatMoney(balance.cents)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
