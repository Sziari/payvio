import { notFound, redirect } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { logoUrl } from "@/lib/company-logo";
import { clientOf } from "@/lib/estimates-client";
import { estimateLabel } from "@/lib/estimates";
import { Notice } from "@/components/ui";
import { EstimateEditor } from "../../estimate-editor";
import { estimateToForm, rowsToForm } from "../../form";

export default async function EditEstimatePage({ params, searchParams }: { params: Promise<{ id: string; estId: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id, estId } = await params;
  const { saved } = await searchParams;
  const { repo } = await requireContext();
  const [job, all, company, clients] = await Promise.all([repo.getJob(id), repo.listEstimates(), repo.getCompany(), repo.listClients()]);
  const est = all.find((e) => e.id === estId);
  if (!job || !est || est.jobId !== id) notFound();
  if (est.status !== "draft" && est.status !== "declined") redirect(`/jobs/${id}/estimates/${estId}`);
  return (
    <>
      {saved && <Notice tone="success" className="mb-4">Draft saved. You can attach files now under Add ons.</Notice>}
      <EstimateEditor
        jobId={id}
        estId={est.id}
        number={est.number}
        numberLabel={estimateLabel(est.number)}
        files={est.files}
        others={all.filter((e) => e.id !== est.id).map((e) => ({ id: e.id, label: `${estimateLabel(e.number)} ${e.name}`, rows: rowsToForm(e.rows) }))}
        company={company}
        job={job}
        logoSrc={logoUrl(company.id, company.logoPath)}
        client={clientOf(clients, job)}
        initial={estimateToForm(est)}
      />
    </>
  );
}
