import Link from "next/link";
import { notFound } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { formatMoney } from "@/lib/money";
import { Badge } from "@/components/ui";
import { JobSectionNav } from "./section-nav";

// Job workspace: job details and a section menu on the left, the chosen section on the right.
export default async function JobLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { repo } = await requireContext();
  const [job, customerInvoices, bills, changeOrders, estimates] = await Promise.all([repo.getJob(id), repo.listCustomerInvoices(), repo.listInvoices(), repo.listChangeOrders(), repo.listEstimates()]);
  if (!job) notFound();
  const invoiceCount = customerInvoices.filter((i) => i.jobId === job.id && i.status !== "void").length;
  const billCount = bills.filter((b) => b.jobId === job.id).length;
  const estimateCount = estimates.filter((e) => e.jobId === job.id && e.status !== "void").length;
  const changeOrderCount = changeOrders.filter((c) => c.jobId === job.id && c.status !== "void").length;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="min-w-0 lg:sticky lg:top-8 lg:self-start">
        <Link href="/jobs" className="text-sm text-muted hover:text-text">
          Jobs /
        </Link>
        <h1 className="mt-1 text-2xl font-bold leading-tight tracking-tight">{job.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge tone={job.archived ? "neutral" : "success"} className="uppercase tracking-wide">
            {job.archived ? "Archived" : "Active"}
          </Badge>
          {job.jobNumber && <span className="text-sm text-muted">Job #{job.jobNumber}</span>}
        </div>

        <dl className="mt-6 space-y-4 text-[15px]">
          {(job.address || job.city) && (
            <div>
              <dt className="text-sm text-muted">Address</dt>
              <dd className="mt-0.5">{[job.address, job.city].filter(Boolean).join(", ")}</dd>
            </div>
          )}
          {job.customer && (
            <div>
              <dt className="text-sm text-muted">Client</dt>
              <dd className="mt-0.5 font-semibold">{job.customer}</dd>
            </div>
          )}
          {job.contractCents > 0 && (
            <div>
              <dt className="text-sm text-muted">Contract</dt>
              <dd className="tabular mt-0.5">{formatMoney(job.contractCents)}</dd>
            </div>
          )}
        </dl>

        <JobSectionNav jobId={job.id} invoiceCount={invoiceCount} billCount={billCount} changeOrderCount={changeOrderCount} estimateCount={estimateCount} />
      </aside>

      <div className="min-w-0">{children}</div>
    </div>
  );
}
