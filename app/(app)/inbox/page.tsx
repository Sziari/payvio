import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { features } from "@/config/features";
import { invoiceWorkflow } from "@/config/workflows";
import { requireContext } from "@/lib/data/context";
import { INBOX_STATUSES, pendingApprovals } from "@/lib/approvals";
import { expiringDiscounts } from "@/lib/calc";
import { formatDate, todayISO } from "@/lib/dates";
import { duplicateReasonText, findDuplicate } from "@/lib/duplicates";
import { setupStatus } from "@/lib/env";
import { formatMoney } from "@/lib/money";
import { Badge, Card, EmptyState, Notice, PageHeader, Table, Td, Th } from "@/components/ui";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";
import type { Invoice } from "@/lib/types";
import { Uploader } from "./uploader";
import { EmailInCard } from "./email-in-card";
import { emailInHealth, inboundAddress } from "@/lib/inbound";
import { EmailInAlert } from "./email-in-alert";

const TABS = [
  { key: "review", label: "To review", match: (i: Invoice) => INBOX_STATUSES.includes(i.status) },
  { key: "open", label: "To pay", match: (i: Invoice) => i.status === "Approved" || i.status === "Scheduled" },
  { key: "paid", label: "Paid", match: (i: Invoice) => i.status === "Paid" },
  { key: "disputed", label: "Disputed", match: (i: Invoice) => i.status === "Disputed" },
  { key: "all", label: "All", match: () => true },
] as const;

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: tabParam } = await searchParams;
  const tab = TABS.find((t) => t.key === tabParam) ?? TABS[0];
  const { repo } = await requireContext();
  const [invoices, jobs, company, messages] = await Promise.all([
    repo.listInvoices(),
    repo.listJobs(),
    repo.getCompany(),
    features.emailInbox ? repo.listInboundMessages(10) : Promise.resolve([]),
  ]);
  const jobName = new Map(jobs.map((j) => [j.id, j.name]));
  const rows = invoices.filter(tab.match);
  const setup = setupStatus();
  const emailHealth = emailInHealth(messages, inboundAddress(company.inboundSlug), new Date(), invoiceWorkflow.emailInQuietDays);
  const discounts = expiringDiscounts(invoices, invoiceWorkflow.earlyPayDiscountAlertDays);
  const today = todayISO();
  // Possible duplicates still open (not paid, not disputed): the newer copy of each pair
  const byId = new Map(invoices.map((i) => [i.id, i]));
  const duplicates = invoices
    .filter((i) => i.status !== "Paid" && i.status !== "Disputed")
    .map((i) => ({ inv: i, match: findDuplicate(i, invoices) }))
    .filter((d): d is { inv: Invoice; match: NonNullable<typeof d.match> } => !!d.match);

  return (
    <>
      <PageHeader title="AP Inbox" description="Upload supplier invoices. The AI fills in the details; you check and confirm." />

      {features.emailInbox && <EmailInAlert health={emailHealth} />}

      {!setup.anthropic && (
        <Notice className="mb-4" title="AI reading is not turned on yet">
          Invoices will still upload, but you&apos;ll type the details yourself. Add an Anthropic API key to turn it on (
          <Link href="/settings/connections" className="underline">
            how
          </Link>
          ).
        </Notice>
      )}

      {duplicates.length > 0 && (
        <div role="alert" className="mb-4 rounded-2xl border-2 border-danger/50 bg-danger/10 p-4">
          <p className="flex items-center gap-2 font-semibold text-danger">
            <AlertTriangle className="size-5" />
            {duplicates.length === 1 ? "1 possible duplicate invoice" : `${duplicates.length} possible duplicate invoices`}:{" "}
            {formatMoney(duplicates.reduce((t, d) => t + d.inv.totalCents, 0))} at risk of being paid twice
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {duplicates.slice(0, 8).map(({ inv, match }) => {
              const original = byId.get(match.id);
              return (
                <li key={inv.id}>
                  <Link href={`/inbox/${inv.id}`} className="font-semibold underline">
                    {inv.vendorName ?? "Invoice"} #{inv.invoiceNumber ?? "(no number)"}, {formatMoney(inv.totalCents)}
                  </Link>{" "}
                  looks like a copy of #{original?.invoiceNumber ?? "(no number)"} from {formatDate(original?.invoiceDate)} ({duplicateReasonText(match.reason)}).
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-muted">Open each one to delete the copy or mark it &quot;Not a duplicate&quot;. They can&apos;t be paid until then.</p>
        </div>
      )}

      {discounts.length > 0 && (
        <Notice className="mb-4" title="Early-pay discounts ending soon">
          <ul className="list-disc pl-5">
            {discounts.map((d) => (
              <li key={d.id}>
                <Link href={`/inbox/${d.id}`} className="underline">
                  {d.vendorName} #{d.invoiceNumber}
                </Link>
                : pay by {formatDate(d.discountDueDate)} to save {d.discountPercent}% (
                {formatMoney(Math.round((d.totalCents * (d.discountPercent ?? 0)) / 100))})
              </li>
            ))}
          </ul>
        </Notice>
      )}

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Uploader />
        </div>
        {features.emailInbox && <EmailInCard address={inboundAddress(company.inboundSlug)} messages={messages} />}
      </div>

      <div className="mb-3 flex gap-1 overflow-x-auto">
        {TABS.map((t) => {
          const count = invoices.filter(t.match).length;
          return (
            <Link
              key={t.key}
              href={`/inbox?tab=${t.key}`}
              className={cn(
                "whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium text-muted hover:bg-surface-2",
                t.key === tab.key && "bg-surface text-text shadow-sm ring-1 ring-border",
              )}
            >
              {t.label} <span className="text-xs">({count})</span>
            </Link>
          );
        })}
      </div>

      <Card>
        {rows.length === 0 ? (
          <EmptyState title={tab.key === "review" ? "Nothing to review" : "No invoices here"}>
            {tab.key === "review" && "New uploads show up here for you to check."}
          </EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Supplier</Th>
                <Th className="hidden sm:table-cell">Invoice #</Th>
                <Th className="hidden md:table-cell">Date</Th>
                <Th className="hidden lg:table-cell">Job</Th>
                <Th>Status</Th>
                <Th className="text-right">Total</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((inv) => {
                const dup = findDuplicate(inv, invoices);
                const waiting = inv.confirmedAt ? pendingApprovals(inv) : [];
                const overdue = inv.dueDate && inv.dueDate < today && (inv.status === "Approved" || inv.status === "Scheduled");
                return (
                  <tr key={inv.id} className="hover:bg-surface-2">
                    <Td>
                      <Link href={`/inbox/${inv.id}`} className="font-medium hover:underline">
                        {inv.vendorName ?? inv.fileName ?? "New invoice"}
                      </Link>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {dup && (
                          <Badge tone="danger">
                            <AlertTriangle className="mr-1 size-3" /> Possible duplicate
                          </Badge>
                        )}
                        {inv.extractionError && <Badge tone="accent">Check by hand</Badge>}
                        {inv.isFinanceCharge && invoiceWorkflow.flagFinanceCharges && <Badge tone="danger">Finance charge</Badge>}
                        {inv.isCreditMemo && <Badge tone="success">Credit</Badge>}
                        {overdue && <Badge tone="danger">Past due</Badge>}
                        {waiting.length > 0 && <Badge tone="accent">Needs {waiting[0].role.replace("_", " ")} approval</Badge>}
                      </div>
                    </Td>
                    <Td className="hidden sm:table-cell">{inv.invoiceNumber ?? "-"}</Td>
                    <Td className="hidden whitespace-nowrap md:table-cell">{formatDate(inv.invoiceDate)}</Td>
                    <Td className="hidden lg:table-cell">
                      {inv.jobId ? jobName.get(inv.jobId) : <span className="text-muted">Not picked</span>}
                    </Td>
                    <Td>
                      <StatusBadge status={inv.status} />
                    </Td>
                    <Td className="tabular text-right">{formatMoney(inv.totalCents)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
