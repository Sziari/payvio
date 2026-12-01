import { costTypes, invoiceWorkflow } from "@/config/workflows";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { formatMoney } from "@/lib/money";

const ROLE: Record<string, string> = {
  owner: "the owner",
  office_manager: "an office manager",
  project_manager: "a project manager",
  estimator: "an estimator",
};

// Read-only view of the rules in config/workflows.ts, in plain English.
export default function ApprovalRulesPage() {
  const w = invoiceWorkflow;
  return (
    <>
      <PageHeader title="Approval rules" description="Who has to approve a supplier invoice before it can be paid." />
      <div className="max-w-3xl space-y-6">
        <Card>
          <CardHeader title="Supplier invoice approvals" />
          <ul className="space-y-3 p-5 text-[15px]">
            <li>
              Under <strong>{formatMoney(w.autoApproveUnder * 100)}</strong>: approved automatically once someone confirms the details.
            </li>
            {w.approvals.map((a) => (
              <li key={a.role}>
                Over <strong>{formatMoney(a.overAmount * 100)}</strong>: needs approval from <strong>{ROLE[a.role] ?? a.role}</strong>.
              </li>
            ))}
            <li>The owner can approve any step.</li>
            {w.requireJobBeforeApproval && <li>Every invoice must be matched to a job before it can be approved.</li>}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Alerts" />
          <ul className="space-y-3 p-5 text-[15px]">
            <li>Late fees and finance charges from suppliers are {w.flagFinanceCharges ? "flagged" : "not flagged"}.</li>
            <li>You&apos;re warned {w.earlyPayDiscountAlertDays} days before an early-pay discount runs out.</li>
          </ul>
        </Card>
        <Card>
          <CardHeader title="Cost types" description="Every invoice line is put into one of these for job costing." />
          <div className="flex flex-wrap gap-2 p-5">
            {costTypes.map((c) => (
              <Badge key={c} className="px-3 py-1 text-sm">{c}</Badge>
            ))}
          </div>
        </Card>
        <p className="text-sm text-muted">Want different limits or roles? Ask your Payvio contact; these are set for your account.</p>
      </div>
    </>
  );
}
