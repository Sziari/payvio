import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brand } from "@/config/brand";
import { estimateByToken, markEstimateViewed } from "@/lib/data/public-estimate";
import { loadContext } from "@/lib/data/context";
import { estimateLabel } from "@/lib/estimates";
import { formatDate, todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { logoUrl } from "@/lib/company-logo";
import { EstimateDocument } from "@/components/billing/estimate-document";
import { EstimateAnswerForm } from "./answer-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Estimate", robots: { index: false, follow: false } };

// What the client sees from the estimate link. No sign-in needed.
export default async function ClientEstimatePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await estimateByToken(token);
  if (!found) notFound();
  const { est, company, job, client } = found;

  const ctx = await loadContext();
  const isSender = !!ctx.repo && !!(await ctx.repo.getEstimate(est.id));
  if (!isSender && est.status === "sent") await markEstimateViewed(token);

  const amount = formatMoney(est.amountCents);
  const expired = est.status === "sent" && !!est.expiresOn && est.expiresOn < todayISO();
  return (
    <div className="min-h-screen bg-bg px-3 py-6 sm:px-4 sm:py-10">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <p className="text-sm text-muted">
            {company.name} · Estimate {estimateLabel(est.number)}
          </p>
          <p className="tabular text-2xl font-bold tracking-tight">{amount}</p>
          {est.expiresOn && est.status === "sent" && !expired && <p className="text-sm text-muted">Valid until {formatDate(est.expiresOn)}</p>}
          <div className="mt-4">
            {expired ? (
              <p className="font-medium text-danger">This estimate expired on {formatDate(est.expiresOn)}. Please ask {company.name} for an updated one.</p>
            ) : est.status === "sent" ? (
              <EstimateAnswerForm token={token} amount={amount} signature={est.requireSignature} terms={!!est.terms} />
            ) : est.status === "accepted" ? (
              <p className="font-medium text-success">Accepted by {est.acceptedByName}. Thank you!</p>
            ) : est.status === "declined" ? (
              <p className="font-medium text-danger">Declined. {company.name} has been told.</p>
            ) : (
              <p className="text-muted">This estimate was withdrawn by {company.name}.</p>
            )}
          </div>
        </div>
        <div className="overflow-hidden rounded-2xl border border-border shadow-card">
          <EstimateDocument est={est} company={company} job={job} client={client} logoSrc={logoUrl(company.id, company.logoPath)} fileHref={(i) => `/api/e/${token}/files/${i}`} />
        </div>
        <p className="text-center text-xs text-muted">Sent with {brand.name}</p>
      </div>
    </div>
  );
}
