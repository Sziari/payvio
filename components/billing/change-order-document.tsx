import { changeOrderLabel, lineTotal, type ChangeOrder } from "@/lib/change-orders";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { businessLines } from "@/lib/invoices/business-lines";
import { contractSplit } from "@/lib/schedule-of-values";
import type { Company, Job } from "@/lib/types";

/** Contract before and after this change order. */
export function changeOrderContract(co: ChangeOrder, job: Job | null) {
  const sov = job?.scheduleOfValues ?? [];
  const others = sov.filter((l) => !l.key.startsWith(`co-${co.id}-`));
  const split = contractSplit(others);
  const original = others.length ? split.originalCents : (job?.contractCents ?? 0);
  return { originalCents: original, previousChangeOrdersCents: split.changeOrdersCents, newTotalCents: original + split.changeOrdersCents + co.amountCents };
}

/** The change order as the client sees it. */
export function ChangeOrderDocument({ co, company, job, logoSrc }: { co: ChangeOrder; company: Company; job: Job | null; logoSrc: string | null }) {
  const c = changeOrderContract(co, job);
  return (
    <div className="bg-white p-6 text-[13px] text-[#18202f] sm:p-10">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="text-3xl font-extrabold tracking-tight">Change order {changeOrderLabel(co.number)}</p>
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

      <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y-2 border-[#18202f] py-4 sm:grid-cols-[1fr_1fr_0.6fr]">
        <div>
          <p className="text-xs font-semibold">To</p>
          <p className="mt-1 text-base font-bold">{job?.customer ?? "-"}</p>
        </div>
        <div>
          <p className="text-xs font-semibold">Project</p>
          <p className="mt-1 text-base font-bold">{job?.name ?? "-"}</p>
          {job && (job.address || job.city) && <p className="text-xs">{[job.address, job.city].filter(Boolean).join(", ")}</p>}
        </div>
        <div>
          <p className="text-xs font-semibold">Date</p>
          <p className="mt-1 text-base font-bold">{formatDate((co.sentAt ?? co.createdAt).slice(0, 10), "numeric")}</p>
        </div>
      </div>

      <h2 className="mt-6 text-lg font-bold">{co.title}</h2>
      {co.description && <p className="mt-1 whitespace-pre-line text-sm">{co.description}</p>}

      <div className="mt-5 overflow-x-auto">
        <table className="tabular w-full min-w-[480px] text-xs">
          <thead>
            <tr className="border-b-2 border-[#18202f] text-right [&>th]:pb-2.5 [&>th]:pl-4 [&>th]:font-semibold">
              <th className="!pl-0 text-left">Description</th>
              <th>Qty</th>
              <th className="text-left">Unit</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {co.lineItems.map((l, i) => (
              <tr key={i} className="border-b border-[#18202f]/80 text-right [&>td]:py-2.5 [&>td]:pl-4">
                <td className="!pl-0 text-left">{l.description}</td>
                <td>{l.quantity}</td>
                <td className="text-left">{l.unit ?? ""}</td>
                <td>{formatMoney(lineTotal(l))}</td>
              </tr>
            ))}
            <tr className="border-t-[3px] border-[#18202f] text-right font-bold [&>td]:py-3">
              <td className="text-left" colSpan={3}>
                Change order total
              </td>
              <td className="text-sm">{formatMoney(co.amountCents)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-8 grid gap-8 sm:grid-cols-2">
        <dl className="tabular space-y-1.5 text-sm">
          <p className="mb-2 font-semibold">Contract summary</p>
          <div className="flex justify-between"><dt>Original contract</dt><dd>{formatMoney(c.originalCents)}</dd></div>
          <div className="flex justify-between"><dt>Previous approved change orders</dt><dd>{formatMoney(c.previousChangeOrdersCents)}</dd></div>
          <div className="flex justify-between"><dt>This change order</dt><dd>{formatMoney(co.amountCents)}</dd></div>
          <div className="flex justify-between border-t border-[#18202f] pt-1.5 font-bold"><dt>New contract total</dt><dd>{formatMoney(c.newTotalCents)}</dd></div>
          {co.daysAdded ? <div className="flex justify-between pt-2"><dt>Schedule impact</dt><dd>{co.daysAdded > 0 ? "+" : ""}{co.daysAdded} days</dd></div> : null}
        </dl>
        <div className="text-sm">
          <p className="mb-2 font-semibold">Approval</p>
          {co.status === "approved" ? (
            <p className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
              Approved by <strong>{co.approvedByName}</strong>
              {co.approvedAt && <> on {formatDate(co.approvedAt.slice(0, 10))}</>}
            </p>
          ) : co.status === "declined" ? (
            <p className="rounded-lg bg-red-50 p-3 text-red-900">
              Declined{co.declinedAt && <> on {formatDate(co.declinedAt.slice(0, 10))}</>}
              {co.declineReason && <>: {co.declineReason}</>}
            </p>
          ) : (
            <p className="text-xs leading-relaxed">
              By approving, the client authorizes this work and agrees the contract sum and schedule change as shown.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
