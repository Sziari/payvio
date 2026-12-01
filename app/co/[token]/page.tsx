import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brand } from "@/config/brand";
import { changeOrderByToken, markChangeOrderViewed } from "@/lib/data/public-change-order";
import { loadContext } from "@/lib/data/context";
import { changeOrderLabel } from "@/lib/change-orders";
import { formatMoney } from "@/lib/money";
import { logoUrl } from "@/lib/company-logo";
import { ChangeOrderDocument } from "@/components/billing/change-order-document";
import { AnswerForm } from "./answer-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Change order", robots: { index: false, follow: false } };

// What the client sees from the approval link. No sign-in needed.
export default async function ClientChangeOrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await changeOrderByToken(token);
  if (!found) notFound();
  const { co, company, job } = found;

  // Count it as "viewed" only when it's not someone from the sender's own company looking
  const ctx = await loadContext();
  const isSender = !!ctx.repo && !!(await ctx.repo.getChangeOrder(co.id));
  if (!isSender && co.status === "sent") await markChangeOrderViewed(token);

  const amount = formatMoney(co.amountCents);
  return (
    <div className="min-h-screen bg-bg px-3 py-6 sm:px-4 sm:py-10">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <p className="text-sm text-muted">
            {company.name} · Change order {changeOrderLabel(co.number)}
          </p>
          <p className="tabular text-2xl font-bold tracking-tight">{amount}</p>
          <div className="mt-4">
            {co.status === "sent" ? (
              <AnswerForm token={token} amount={amount} />
            ) : co.status === "approved" ? (
              <p className="font-medium text-success">Approved by {co.approvedByName}. Thank you!</p>
            ) : co.status === "declined" ? (
              <p className="font-medium text-danger">Declined. {company.name} has been told.</p>
            ) : (
              <p className="text-muted">This change order was withdrawn by {company.name}.</p>
            )}
          </div>
        </div>
        <div className="overflow-hidden rounded-2xl border border-border shadow-card">
          <ChangeOrderDocument co={co} company={company} job={job} logoSrc={logoUrl(company.id, company.logoPath)} />
        </div>
        <p className="text-center text-xs text-muted">Sent with {brand.name}</p>
      </div>
    </div>
  );
}
