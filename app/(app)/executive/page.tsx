import Link from "next/link";
import { AlertTriangle, ArrowRight, CircleAlert, CheckCircle2 } from "lucide-react";
import { executiveConfig, type ExecutiveSection, type ExecutiveView } from "@/config/executive";
import { requireContext } from "@/lib/data/context";
import { executiveSummary } from "@/lib/executive";
import { formatDate, formatMonth, todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { Card, PageHeader, Table, Td, Th } from "@/components/ui";
import { BilledVsCostChart, CashLineChart } from "@/components/charts";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const fm = (c: number) => formatMoney(c);

/** A big number with a label and an optional note under it. */
function Stat({ label, value, note, tone, href }: { label: string; value: string; note?: string; tone?: "danger" | "success"; href?: string }) {
  const body = (
    <>
      <p className="text-sm text-muted">{label}</p>
      <p className={cn("tabular mt-1 text-2xl font-bold tracking-tight", tone === "danger" && "text-danger", tone === "success" && "text-success")}>{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
    </>
  );
  return href ? (
    <Link href={href} className="block rounded-xl p-1 transition hover:bg-surface-2">
      {body}
    </Link>
  ) : (
    <div className="p-1">{body}</div>
  );
}

function Section({ title, question, headline, children }: { title: string; question: string; headline: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-xl font-bold tracking-tight">{title}</h2>
        <p className="text-sm text-muted">{question}</p>
      </div>
      <p className="rounded-xl border border-border bg-surface px-4 py-3 text-[15px] font-medium shadow-card">{headline}</p>
      {children}
    </section>
  );
}

export default async function ExecutivePage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view: v } = await searchParams;
  const view: ExecutiveView = v === "ceo" ? "ceo" : "cfo";
  const { repo } = await requireContext();
  const [company, accounts, bills, payments, recurring, jobs, invoices, changeOrders, estimates] = await Promise.all([
    repo.getCompany(),
    repo.listBankAccounts(),
    repo.listInvoices(),
    repo.listPayments(),
    repo.listRecurring(),
    repo.listJobs(),
    repo.listCustomerInvoices(),
    repo.listChangeOrders(),
    repo.listEstimates(),
  ]);
  const today = todayISO();
  const r = executiveSummary({ today, company, accounts, bills, payments, recurring, jobs, invoices, changeOrders, estimates });
  const target = executiveConfig.targetMarginPercent;

  const sections: Record<ExecutiveSection, React.ReactNode> = {
    cash: (
      <Section key="cash" title="Cash outlook" question="Are we going to be OK on cash?" headline={r.cash.headline}>
        <Card className="p-5">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Cash today" value={fm(r.cash.cashCents)} note={r.cash.cashSource === "bank" ? "From your bank" : "Entered by hand"} href="/forecast" />
            <Stat label="Lowest point (13 weeks)" value={fm(r.cash.lowCents)} note={`Week of ${formatDate(r.cash.lowWeek)}`} tone={r.cash.below ? "danger" : undefined} href="/forecast" />
            <Stat label="Weeks of payroll covered" value={r.cash.weeksOfPayroll === null ? "-" : String(r.cash.weeksOfPayroll)} note="Cash today ÷ weekly payroll" />
            <Stat label="Your minimum" value={fm(r.cash.minCashCents)} note="Set in Cash Forecast" />
          </div>
          <div className="mt-4">
            <CashLineChart data={r.cash.series} minCents={r.cash.minCashCents} height={220} />
          </div>
        </Card>
      </Section>
    ),
    money: (
      <Section key="money" title="Who owes us, and who we owe" question="Who should we call, and what should we pay?" headline={r.money.headline}>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <p className="font-semibold">Money in</p>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <Stat label="Clients owe us" value={fm(r.money.receivableCents)} href="/billing" />
              <Stat label="Past due" value={fm(r.money.overdueCents)} tone={r.money.overdueCents ? "danger" : undefined} href="/billing" />
              <Stat label="Retention held" value={fm(r.money.retentionCents)} note="Paid at job completion" />
            </div>
            <div className="mt-4 space-y-1.5">
              {r.money.aging.map((b) => (
                <div key={b.label} className="grid grid-cols-[90px_minmax(0,1fr)_110px] items-center gap-3 text-sm">
                  <span className="text-muted">{b.label}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <span
                      className={cn("block h-full rounded-full", b.label === "Current" ? "bg-success" : b.label === "1-30 days" ? "bg-accent" : "bg-danger")}
                      style={{ width: `${r.money.receivableCents ? (b.cents / r.money.receivableCents) * 100 : 0}%` }}
                    />
                  </span>
                  <span className="tabular text-right font-medium">{fm(b.cents)}</span>
                </div>
              ))}
            </div>
            {r.money.latePayers.length > 0 && (
              <div className="mt-4 border-t border-border pt-3">
                <p className="text-sm font-semibold">Late payers to call</p>
                {r.money.latePayers.map((p) => (
                  <p key={p.name} className="mt-1 flex justify-between text-sm">
                    <span>{p.name}</span>
                    <span className="tabular font-semibold text-danger">{fm(p.cents)}</span>
                  </p>
                ))}
              </div>
            )}
          </Card>
          <Card className="p-5">
            <p className="font-semibold">Money out</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Stat label="Bills due in 14 days" value={fm(r.money.due14Cents)} href="/inbox" />
              <Stat label="Bills past due" value={fm(r.money.overdueBillsCents)} tone={r.money.overdueBillsCents ? "danger" : undefined} href="/inbox" />
              <Stat
                label="Early-pay savings available"
                value={fm(r.money.discountSavingsCents)}
                note={r.money.discountCount ? `${r.money.discountCount} bill${r.money.discountCount === 1 ? "" : "s"} in the next 14 days` : "None expiring soon"}
                tone={r.money.discountSavingsCents ? "success" : undefined}
                href="/inbox"
              />
              <Stat label="Finance charges paid this year" value={fm(r.money.financeChargesCents)} note="Late fees from suppliers" tone={r.money.financeChargesCents ? "danger" : undefined} />
            </div>
          </Card>
        </div>
      </Section>
    ),
    jobs: (
      <Section
        key="jobs"
        title="Job profitability"
        question="Which jobs are making or losing money?"
        headline={
          r.jobs.some((j) => j.flag === "red")
            ? `${r.jobs.filter((j) => j.flag === "red").length} job${r.jobs.filter((j) => j.flag === "red").length === 1 ? " has" : "s have"} costs running ahead of billing. Check them first: either bill the work done, or the job is going over.`
            : r.jobs.some((j) => j.flag === "yellow")
              ? `No job is spending more than it has billed, but ${r.jobs.filter((j) => j.flag === "yellow").length} are below your ${target}% margin target.`
              : `All active jobs are at or above your ${target}% margin target on what's been billed.`
        }
      >
        <Card className="overflow-hidden">
          <Table>
            <thead>
              <tr>
                <Th>Job</Th>
                <Th className="text-right">Contract</Th>
                <Th className="text-right">Billed</Th>
                <Th className="hidden text-right md:table-cell">Costs</Th>
                <Th className="text-right">Margin so far</Th>
                <Th className="hidden text-right md:table-cell">Left to bill</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {r.jobs.map((j) => (
                <tr key={j.id} className="hover:bg-surface-2/50">
                  <Td className="font-semibold">
                    <Link href={`/jobs/${j.id}/contract`} className="hover:underline">
                      {j.name}
                    </Link>
                  </Td>
                  <Td className="tabular text-right">{fm(j.contractCents)}</Td>
                  <Td className="tabular text-right">
                    {fm(j.billedCents)}
                    <span className="block text-xs text-muted">{j.billedPercent}%</span>
                  </Td>
                  <Td className="tabular hidden text-right md:table-cell">{fm(j.costCents)}</Td>
                  <Td className={cn("tabular text-right font-semibold", j.marginPercent !== null && j.marginPercent < target && "text-danger")}>
                    {j.marginPercent === null ? "-" : `${j.marginPercent}%`}
                  </Td>
                  <Td className="tabular hidden text-right md:table-cell">{fm(j.leftToBillCents)}</Td>
                  <Td>
                    <span className="flex items-center gap-1.5 whitespace-nowrap text-sm">
                      <span className={cn("size-2.5 rounded-full", j.flag === "red" ? "bg-danger" : j.flag === "yellow" ? "bg-accent" : "bg-success")} />
                      {j.reason}
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="border-t border-border/70 px-5 py-3 text-xs text-muted">
            Margin so far = (billed - supplier costs) ÷ billed. Labor and overhead aren&apos;t in Payvio yet, so real margins are lower.
          </p>
        </Card>
      </Section>
    ),
    pipeline: (
      <Section key="pipeline" title="Pipeline and backlog" question="Is there enough work coming?" headline={r.pipeline.headline}>
        <Card className="p-5">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Backlog (left to bill)" value={fm(r.pipeline.backlogCents)} note={r.pipeline.backlogMonths !== null ? `About ${r.pipeline.backlogMonths} months of payroll` : "Signed work not billed yet"} />
            <Stat label="Estimates waiting" value={fm(r.pipeline.estimatesWaitingCents)} note={`${r.pipeline.estimatesWaitingCount} sent, not answered`} />
            <Stat label="Win rate (12 months)" value={r.pipeline.winRate === null ? "-" : `${r.pipeline.winRate}%`} note={`${fm(r.pipeline.wonCents)} won`} />
            <Stat label="Change orders waiting" value={fm(r.pipeline.changeOrdersWaitingCents)} note={`${r.pipeline.changeOrdersWaitingCount} waiting for the client`} tone={r.pipeline.changeOrdersWaitingCount ? "danger" : undefined} />
          </div>
        </Card>
      </Section>
    ),
    trends: (
      <Section
        key="trends"
        title="Trends"
        question="Are we getting better or worse?"
        headline={`Over the last ${executiveConfig.trendMonths} months you billed ${fm(r.trends.rows.reduce((t, m) => t + m.billedCents, 0))} against ${fm(r.trends.rows.reduce((t, m) => t + m.costCents, 0))} of supplier costs.${r.trends.daysToPay !== null ? ` Clients take ${r.trends.daysToPay} days on average to pay.` : ""}`}
      >
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Card className="p-5">
            <div className="mb-2 flex flex-wrap gap-4 text-xs text-muted">
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-primary" /> Billed to clients</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-accent" /> Supplier costs</span>
            </div>
            <BilledVsCostChart data={r.trends.rows} />
          </Card>
          <Card className="p-5">
            <p className="font-semibold">Gross margin by month</p>
            <div className="mt-3 space-y-2">
              {r.trends.rows.map((m) => (
                <p key={m.month} className="flex justify-between text-sm">
                  <span className="text-muted">{formatMonth(m.month)}</span>
                  <span className={cn("tabular font-semibold", m.marginPercent !== null && m.marginPercent < target && "text-danger")}>
                    {m.marginPercent === null ? "-" : `${m.marginPercent}%`}
                  </span>
                </p>
              ))}
            </div>
            <div className="mt-4 border-t border-border pt-3">
              <Stat label="Average days to get paid" value={r.trends.daysToPay === null ? "-" : `${r.trends.daysToPay} days`} />
            </div>
          </Card>
        </div>
      </Section>
    ),
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Executive"
        description={`${company.name} at a glance, ${formatDate(today)}. Everything here updates from your invoices, bills, jobs and bank.`}
        actions={
          <div className="flex rounded-xl border border-border bg-surface p-1 shadow-sm" role="tablist">
            {(Object.keys(executiveConfig.views) as ExecutiveView[]).map((k) => (
              <Link
                key={k}
                href={`/executive?view=${k}`}
                role="tab"
                aria-selected={view === k}
                className={cn("rounded-lg px-3.5 py-1.5 text-sm font-semibold", view === k ? "bg-primary text-white" : "text-muted hover:text-text")}
              >
                {executiveConfig.views[k].label}
              </Link>
            ))}
          </div>
        }
      />

      <Card className="p-5">
        <p className="flex items-center gap-2 font-semibold">
          {r.alerts.length ? <AlertTriangle className="size-5 text-danger" /> : <CheckCircle2 className="size-5 text-success" />}
          {r.alerts.length ? "Needs your attention today" : "Nothing urgent today"}
        </p>
        {r.alerts.length > 0 && (
          <ul className="mt-3 divide-y divide-border/70">
            {r.alerts.map((a, i) => (
              <li key={i}>
                <Link href={a.href} className="group flex items-start gap-3 py-2.5 text-[15px]">
                  <CircleAlert className={cn("mt-0.5 size-4 shrink-0", a.tone === "danger" ? "text-danger" : "text-accent")} />
                  <span className="flex-1">{a.text}</span>
                  <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted group-hover:text-text" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {executiveConfig.views[view].sections.map((s) => sections[s])}
    </div>
  );
}
