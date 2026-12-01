import { estimateFormat, estimateLabel, estimateTotals, paymentAmounts, priceRows, type Estimate } from "@/lib/estimates";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { businessLines } from "@/lib/invoices/business-lines";
import type { Company, Job } from "@/lib/types";

export type EstimateDocData = Pick<
  Estimate,
  | "number" | "name" | "status" | "rows" | "paymentSchedule" | "summary" | "terms" | "coverPage" | "requireSignature"
  | "expiresOn" | "files" | "format" | "acceptedAt" | "acceptedByName" | "declinedAt" | "declineReason" | "sentAt" | "createdAt"
>;

/** The estimate as the client sees it (also the editor's Preview tab). Works on the server and in the browser. */
export function EstimateDocument({
  est,
  company,
  job,
  logoSrc,
  fileHref,
  client,
}: {
  est: EstimateDocData;
  company: Company;
  job: Job | null;
  logoSrc: string | null;
  fileHref?: (index: number) => string;
  client?: { name: string; address: string | null } | null;
}) {
  const fmt = estimateFormat(est.format);
  // $0 lines can be hidden; group headings always stay
  const priced = priceRows(est.rows).filter((r) => fmt.zeroItems || r.type === "group" || r.totalCents !== 0);
  const showUnitPrice = fmt.total && fmt.unitPrice;
  const showMarkup = fmt.total && fmt.markup;
  const cols = 1 + (fmt.quantity ? 2 : 0) + (showUnitPrice ? 1 : 0) + (showMarkup ? 1 : 0) + (fmt.total ? 1 : 0);
  const clientName = client?.name ?? job?.customer ?? null;
  const totals = estimateTotals(est.rows);
  const date = formatDate((est.sentAt ?? est.createdAt).slice(0, 10), "numeric");
  // Items after a group heading are indented under it
  const inGroup = (i: number) => priced.slice(0, i).some((r) => r.type === "group");
  // Subtotal for each group, shown on its heading row
  const groupTotal = (i: number) => {
    let t = 0;
    for (let j = i + 1; j < priced.length && priced[j].type !== "group"; j++) if (priced[j].type === "item") t += priced[j].totalCents;
    return t;
  };

  return (
    <div className="bg-white text-[13px] text-[#18202f]">
      {est.coverPage && (
        <section className="flex min-h-[560px] flex-col justify-between border-b-2 border-[#18202f] p-6 sm:p-12">
          <div>
            {logoSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoSrc} alt={company.name} className="max-h-32 max-w-[260px] object-contain" />
            )}
          </div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#6b7280]">Estimate {estimateLabel(est.number)}</p>
            <p className="mt-3 text-4xl font-extrabold leading-tight tracking-tight">{est.name}</p>
            {job && <p className="mt-3 text-lg">{[job.name, [job.address, job.city].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p>}
            {clientName && <p className="mt-1 text-lg">Prepared for {clientName}</p>}
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4 text-sm">
            <div>
              <p className="font-bold">{company.name}</p>
              {businessLines(company).map((l) => (
                <p key={l}>{l}</p>
              ))}
            </div>
            <p className="font-semibold">{date}</p>
          </div>
        </section>
      )}

      <section className="p-6 sm:p-10">
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <p className="text-lg font-bold">Estimate {estimateLabel(est.number)}</p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight">{est.name}</p>
            <p className="mt-2 font-bold">{company.name}</p>
            {businessLines(company).map((l) => (
              <p key={l} className="leading-snug">{l}</p>
            ))}
          </div>
          {logoSrc && !est.coverPage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoSrc} alt={company.name} className="max-h-28 max-w-[200px] shrink-0 object-contain" />
          )}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y-2 border-[#18202f] py-4 sm:grid-cols-[1fr_1fr_0.5fr_0.5fr]">
          <div>
            <p className="text-xs font-semibold">Prepared for</p>
            <p className="mt-1 text-base font-bold">{clientName ?? "-"}</p>
            {client?.address && <p className="whitespace-pre-line text-xs">{client.address}</p>}
          </div>
          <div>
            <p className="text-xs font-semibold">Address</p>
            <p className="mt-1 text-base font-bold">{job?.address || job?.name || "-"}</p>
            {job?.city && <p className="text-xs">{job.city}</p>}
          </div>
          <div>
            <p className="text-xs font-semibold">{est.sentAt ? "Sent on" : "Date"}</p>
            <p className="mt-1 text-base font-bold">{date}</p>
          </div>
          <div>
            <p className="text-xs font-semibold">{est.expiresOn ? "Valid until" : ""}</p>
            {est.expiresOn && <p className="mt-1 text-base font-bold">{formatDate(est.expiresOn, "numeric")}</p>}
          </div>
        </div>

        {est.summary && (
          <div className="mt-6">
            <p className="text-sm font-semibold">Project summary</p>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{est.summary}</p>
          </div>
        )}

        <div className="mt-6 overflow-x-auto">
          <table className="tabular w-full min-w-[480px] text-xs">
            <thead>
              <tr className="border-b-2 border-[#18202f] text-right [&>th]:pb-2.5 [&>th]:pl-4 [&>th]:font-semibold">
                <th className="!pl-0 text-left">Description</th>
                {fmt.quantity && <th>Qty</th>}
                {fmt.quantity && <th className="text-left">Unit</th>}
                {showUnitPrice && <th>Unit price</th>}
                {showMarkup && <th>Markup</th>}
                {fmt.total && <th>Amount</th>}
              </tr>
            </thead>
            <tbody>
              {priced.map((r, i) =>
                r.type === "group" ? (
                  <tr key={i} className="border-b border-[#18202f]/80 text-sm font-bold [&>td]:pb-2 [&>td]:pt-4">
                    <td colSpan={fmt.total ? cols - 1 : cols}>{r.description}</td>
                    {fmt.total && <td className="text-right">{fmt.groupPricing ? formatMoney(groupTotal(i)) : ""}</td>}
                  </tr>
                ) : (
                  <tr key={i} className="border-b border-[#18202f]/30 text-right [&>td]:py-2.5 [&>td]:pl-4">
                    <td className={`!pl-0 text-left ${inGroup(i) && r.type === "item" ? "sm:!pl-4" : ""}`}>
                      {r.description}
                      {r.type === "fee" && <span className="text-[#6b7280]"> ({r.percent}%)</span>}
                    </td>
                    {fmt.quantity && <td>{r.type === "item" ? r.quantity : ""}</td>}
                    {fmt.quantity && <td className="text-left">{r.type === "item" ? (r.unit ?? "") : ""}</td>}
                    {showUnitPrice && <td>{r.type === "item" && r.quantity ? formatMoney(Math.round(r.totalCents / r.quantity)) : ""}</td>}
                    {showMarkup && <td>{r.type === "item" ? `${r.markupPercent}%` : ""}</td>}
                    {fmt.total && <td>{formatMoney(r.totalCents)}</td>}
                  </tr>
                ),
              )}
              <tr className="border-t-[3px] border-[#18202f] text-right font-bold [&>td]:py-3">
                <td className="text-left" colSpan={Math.max(cols - 1, 1)}>
                  Estimate total
                </td>
                <td className="text-base">{formatMoney(totals.totalCents)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {fmt.paymentSchedule && est.paymentSchedule && est.paymentSchedule.length > 0 && (
          <div className="mt-8">
            <p className="text-sm font-semibold">Payment schedule</p>
            <table className="tabular mt-2 w-full text-sm">
              <tbody>
                {paymentAmounts(est.paymentSchedule, totals.totalCents).map((p, i) => (
                  <tr key={i} className="border-b border-[#18202f]/30 [&>td]:py-2">
                    <td>{p.description}</td>
                    <td className="w-20 text-right text-[#6b7280]">{p.percent}%</td>
                    <td className="w-32 text-right font-semibold">{formatMoney(p.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {est.terms && (
          <div className="mt-8">
            <p className="text-sm font-semibold">Terms and conditions</p>
            <p className="mt-2 whitespace-pre-line text-xs leading-relaxed">{est.terms}</p>
          </div>
        )}

        {est.files.length > 0 && (
          <div className="mt-8">
            <p className="text-sm font-semibold">Attached files</p>
            <ul className="mt-2 space-y-1 text-sm">
              {est.files.map((f, i) => (
                <li key={f.path}>
                  {fileHref ? (
                    <a href={fileHref(i)} target="_blank" className="underline">
                      {f.name}
                    </a>
                  ) : (
                    f.name
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-10 grid gap-8 sm:grid-cols-2">
          <div />
          <div className="text-sm">
            {est.status === "accepted" ? (
              <div className="border-t border-[#18202f] pt-2">
                {est.requireSignature && <p className="font-[cursive] text-3xl italic">{est.acceptedByName}</p>}
                <p className="mt-1">
                  Accepted by <strong>{est.acceptedByName}</strong>
                  {est.acceptedAt && <> on {formatDate(est.acceptedAt.slice(0, 10))}</>}
                </p>
              </div>
            ) : est.status === "declined" ? (
              <p className="rounded-lg bg-red-50 p-3 text-red-900">
                Declined{est.declineReason && <>: {est.declineReason}</>}
              </p>
            ) : est.requireSignature ? (
              <div>
                <div className="h-12 border-b border-[#18202f]" />
                <p className="mt-1 text-xs">Client signature and date</p>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
