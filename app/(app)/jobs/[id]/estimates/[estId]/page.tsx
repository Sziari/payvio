import { notFound } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { appUrl } from "@/lib/env";
import { emailSendingConfigured } from "@/lib/email/send";
import { logoUrl } from "@/lib/company-logo";
import { clientOf } from "@/lib/estimates-client";
import { estimateLabel, estimateStatus } from "@/lib/estimates";
import { todayISO } from "@/lib/dates";
import { Badge, Card } from "@/components/ui";
import { EstimateDocument } from "@/components/billing/estimate-document";
import { EstimateActions } from "./estimate-actions";

export default async function EstimatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; estId: string }>;
  searchParams: Promise<{ send?: string }>;
}) {
  const { id, estId } = await params;
  const { send } = await searchParams;
  const { repo, user } = await requireContext();
  const [est, job, company, clients] = await Promise.all([repo.getEstimate(estId), repo.getJob(id), repo.getCompany(), repo.listClients()]);
  if (!est || est.jobId !== id || !job) notFound();
  const s = estimateStatus(est, todayISO());
  const client = clients.find((c) => c.id === job.clientId);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-[1.6rem] font-bold tracking-tight">
            Estimate {estimateLabel(est.number)} · {est.name}
          </h2>
          <Badge tone={s.tone} className="uppercase tracking-wide">{s.label}</Badge>
        </div>
        <EstimateActions
          id={est.id}
          jobId={id}
          status={est.status}
          label={estimateLabel(est.number)}
          clientEmail={est.sentTo ?? client?.email ?? ""}
          companyName={company.name}
          publicLink={`${appUrl()}/e/${est.publicToken}`}
          emailReady={emailSendingConfigured()}
          canManage={user.role === "owner" || user.role === "office_manager"}
          openSend={send === "1"}
        />
      </div>
      {est.status === "sent" && (
        <p className="mb-4 text-sm text-muted">
          Sent{est.sentTo ? ` to ${est.sentTo}` : ""}. {est.viewedAt ? "The client has opened it." : "The client hasn't opened it yet."}
        </p>
      )}
      <Card className="overflow-hidden">
        <EstimateDocument est={est} company={company} job={job} client={clientOf(clients, job)} logoSrc={logoUrl(company.id, company.logoPath)} fileHref={(i) => `/api/estimates/${est.id}/files/${i}`} />
      </Card>
    </>
  );
}
