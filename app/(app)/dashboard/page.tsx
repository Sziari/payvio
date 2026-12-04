import { revalidatePath } from "next/cache";
import { defaultDashboard, type WidgetPlacement } from "@/config/dashboard";
import { invoiceWorkflow } from "@/config/workflows";
import { brand } from "@/config/brand";
import { requireContext } from "@/lib/data/context";
import { INBOX_STATUSES } from "@/lib/approvals";
import { cashOnHandCents, computeKpis, costByMonth, jobCostSummary, vendorBalances } from "@/lib/calc";
import { todayISO } from "@/lib/dates";
import { findDuplicate } from "@/lib/duplicates";
import { buildForecast } from "@/lib/forecast";
import { Notice } from "@/components/ui";
import { TodaySummary } from "@/components/dashboard/today-summary";
import { DashboardGrid } from "@/components/widgets/dashboard-grid";
import { GetStartedChecklist, type ChecklistItem } from "@/components/onboarding/checklist";
import { features } from "@/config/features";
import { emailInHealth, inboundAddress } from "@/lib/inbound";
import { EmailInAlert } from "../inbox/email-in-alert";
import type { DashboardData } from "@/components/widgets/types";

async function saveLayout(layout: WidgetPlacement[] | null) {
  "use server";
  const { repo } = await requireContext();
  // Keep only well-formed placements
  const clean = layout
    ?.filter((p) => typeof p.id === "string" && typeof p.widget === "string")
    .map((p) => ({
      id: p.id.slice(0, 80),
      widget: p.widget.slice(0, 60),
      title: String(p.title ?? "").slice(0, 80),
      x: Math.max(0, Math.min(11, Math.round(p.x))),
      y: Math.max(0, Math.round(p.y)),
      w: Math.max(1, Math.min(12, Math.round(p.w))),
      h: Math.max(1, Math.min(20, Math.round(p.h))),
      ...(typeof p.props?.metric === "string" ? { props: { metric: p.props.metric.slice(0, 40) } } : {}),
    }))
    .slice(0, 40);
  await repo.saveLayout(clean ?? null);
  revalidatePath("/dashboard");
}

/** "shawyan@advanceconcreteca.com" -> "Shawyan"; null for shared mailboxes like ap@ or info@ */
function firstNameFromEmail(email: string | null): string | null {
  const local = email?.split("@")[0]?.split(/[._+-]/)[0] ?? "";
  if (!/^[a-z]{2,20}$/i.test(local)) return null;
  if (["ap", "ar", "info", "admin", "office", "accounting", "billing", "demo", "contact", "hello", "team"].includes(local.toLowerCase())) return null;
  return local[0].toUpperCase() + local.slice(1).toLowerCase();
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const { repo, user } = await requireContext();
  const [company, invoices, jobs, payments, recurring, accounts, saved, connections, emails] = await Promise.all([
    repo.getCompany(),
    repo.listInvoices(),
    repo.listJobs(),
    repo.listPayments(),
    repo.listRecurring(),
    repo.listBankAccounts(),
    repo.getLayout(),
    repo.listConnections(),
    repo.listInboundMessages(10),
  ]);
  const today = todayISO();
  const emailHealth = emailInHealth(emails, inboundAddress(company.inboundSlug), new Date(), invoiceWorkflow.emailInQuietDays);
  const cash = cashOnHandCents(company, accounts);
  const inbox = invoices.filter((i) => INBOX_STATUSES.includes(i.status));

  const data: DashboardData = {
    kpis: computeKpis({ company, accounts, invoices, payments, recurring, today }),
    minCashCents: company.minCashCents,
    forecast: buildForecast({
      today,
      startingCashCents: cash.cents,
      minCashCents: company.minCashCents,
      payments,
      recurring,
      invoices,
    }).map(({ start, endingCents, belowMin, inflowCents, outflowCents }) => ({ start, endingCents, belowMin, inflowCents, outflowCents })),
    inbox: inbox.slice(0, 20).map((i) => ({
      id: i.id,
      vendor: i.vendorName ?? i.fileName ?? "New invoice",
      totalCents: i.totalCents,
      status: i.status,
      flag: findDuplicate(i, invoices)
        ? "Possible duplicate"
        : i.isFinanceCharge && invoiceWorkflow.flagFinanceCharges
          ? "Finance charge"
          : null,
    })),
    inboxCount: inbox.length,
    jobCosts: jobs
      .filter((j) => !j.archived)
      .map((j) => {
        const s = jobCostSummary(j, invoices);
        return { id: j.id, name: j.name, totalCents: s.totalCents, budgetCents: s.budgetCents, contractCents: j.contractCents };
      }),
    vendorBalances: vendorBalances(invoices).slice(0, 15),
    materialByMonth: costByMonth(invoices, { costType: "Material", months: 6, today }),
  };

  const checklist: ChecklistItem[] = [
    {
      key: "company",
      title: "Add your company details",
      detail: "Address and phone, for your records and reports.",
      href: "/settings/business",
      done: !!company.address && !!company.city,
    },
    {
      key: "jobs",
      title: "Add your active jobs",
      detail: "Job numbers and site addresses let invoices match to the right job.",
      href: "/jobs/new",
      done: jobs.some((j) => !j.archived),
    },
    ...(features.emailInbox
      ? [
          {
            key: "email",
            title: "Set up invoice email",
            detail: "Forward supplier invoices from your AP mailbox. Takes about 5 minutes.",
            href: "/settings/email",
            done: emailHealth.kind === "ok" || emailHealth.kind === "quiet", // a real email arrived, not just a confirmation
          },
        ]
      : []),
    {
      key: "invoice",
      title: "Review your first invoice",
      detail: "Upload one, check what the AI read, and press Confirm.",
      href: "/inbox",
      done: invoices.some((i) => !!i.confirmedAt),
    },
    {
      key: "cash",
      title: "Set up your cash forecast",
      detail: "Payroll, loans and leases, plus what customers owe you.",
      href: "/forecast",
      done: recurring.length > 0 && payments.length > 0,
    },
    ...(features.bankFeed
      ? [{ key: "bank", title: "Connect your bank", detail: "Cash on hand updates by itself.", href: "/settings/connections", done: connections.some((c) => c.provider === "plaid") }]
      : []),
    ...(features.quickbooksSync
      ? [{ key: "qbo", title: "Connect QuickBooks", detail: "Send approved bills over without retyping.", href: "/settings/connections", done: connections.some((c) => c.provider === "quickbooks") }]
      : []),
  ];

  return (
    <>
      <TodaySummary
        greetingName={user.fullName?.trim().split(/\s+/)[0] || firstNameFromEmail(user.email) || company.name}
        cashCents={data.kpis.cashOnHand}
        weeksOfPayroll={data.kpis.weeksOfPayroll}
        inboxCount={data.inboxCount}
        lowWeek={data.forecast.find((w) => w.belowMin) ?? null}
        overBudgetJobs={data.jobCosts.filter((j) => j.budgetCents > 0 && j.totalCents > j.budgetCents)}
        arOverdueCents={data.kpis.arOverdue}
      />
      {features.emailInbox && <EmailInAlert health={emailHealth} />}
      {welcome && (
        <Notice tone="success" className="mb-4" title={`Welcome to ${brand.name}!`}>
          Follow the steps below to get set up. Most companies finish in under an hour.
        </Notice>
      )}
      <GetStartedChecklist items={checklist} companyId={company.id} />
      <DashboardGrid data={data} layout={saved ?? defaultDashboard} isCustom={!!saved} onSave={saveLayout} />
    </>
  );
}
