import { notFound } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { logoUrl } from "@/lib/company-logo";
import { clientOf } from "@/lib/estimates-client";
import { defaultEstimateFormat, estimateLabel } from "@/lib/estimates";
import { EstimateEditor } from "../estimate-editor";
import { rowsToForm } from "../form";

export default async function NewEstimatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo } = await requireContext();
  const [job, all, company, clients] = await Promise.all([repo.getJob(id), repo.listEstimates(), repo.getCompany(), repo.listClients()]);
  if (!job) notFound();
  const next = all.reduce((m, e) => Math.max(m, e.number), 0) + 1;
  return (
    <EstimateEditor
      jobId={id}
      estId={null}
      number={next}
      numberLabel={estimateLabel(next)}
      files={[]}
      others={all.map((e) => ({ id: e.id, label: `${estimateLabel(e.number)} ${e.name}`, rows: rowsToForm(e.rows) }))}
      company={company}
      job={job}
      logoSrc={logoUrl(company.id, company.logoPath)}
      client={clientOf(clients, job)}
      initial={{
        name: job.name,
        rows: [],
        paymentEnabled: false,
        payments: [],
        summaryEnabled: false,
        summary: "",
        termsEnabled: false,
        terms: "",
        coverPage: false,
        requireSignature: false,
        expiresEnabled: false,
        expiresOn: "",
        format: defaultEstimateFormat,
      }}
    />
  );
}
