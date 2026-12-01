import { notFound } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { appUrl } from "@/lib/env";
import { emailSendingConfigured } from "@/lib/email/send";
import { logoUrl } from "@/lib/company-logo";
import { changeOrderLabel, changeOrderStatus } from "@/lib/change-orders";
import { Badge, Card } from "@/components/ui";
import { ChangeOrderDocument } from "@/components/billing/change-order-document";
import { ChangeOrderActions } from "./co-actions";

export default async function ChangeOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; coId: string }>;
  searchParams: Promise<{ send?: string }>;
}) {
  const { id, coId } = await params;
  const { send } = await searchParams;
  const { repo, user } = await requireContext();
  const [co, job, company, clients] = await Promise.all([repo.getChangeOrder(coId), repo.getJob(id), repo.getCompany(), repo.listClients()]);
  if (!co || co.jobId !== id || !job) notFound();
  const s = changeOrderStatus(co);
  const client = clients.find((c) => c.id === job.clientId);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-[1.6rem] font-bold tracking-tight">
            {changeOrderLabel(co.number)} · {co.title}
          </h2>
          <Badge tone={s.tone} className="uppercase tracking-wide">{s.label}</Badge>
        </div>
        <ChangeOrderActions
          id={co.id}
          jobId={id}
          status={co.status}
          label={changeOrderLabel(co.number)}
          clientEmail={co.sentTo ?? client?.email ?? ""}
          companyName={company.name}
          publicLink={`${appUrl()}/co/${co.publicToken}`}
          emailReady={emailSendingConfigured()}
          canManage={user.role === "owner" || user.role === "office_manager"}
          openSend={send === "1"}
        />
      </div>
      {co.status === "sent" && (
        <p className="mb-4 text-sm text-muted">
          Sent{co.sentTo ? ` to ${co.sentTo}` : ""}. {co.viewedAt ? "The client has opened it." : "The client hasn't opened it yet."} When they approve it
          from the link, it&apos;s added to the prime contract automatically.
        </p>
      )}
      <Card className="overflow-hidden">
        <ChangeOrderDocument co={co} company={company} job={job} logoSrc={logoUrl(company.id, company.logoPath)} />
      </Card>
    </>
  );
}
