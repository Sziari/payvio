// The numbers behind the executive dashboard. Pure functions, unit-tested.
import { executiveConfig } from "@/config/executive";
import { cashOnHandCents, isCosted, isOpenPayable, jobCostSummary, weeklyPayrollCents, expiringDiscounts } from "@/lib/calc";
import { invoiceTotals, invoiceLabel, type CustomerInvoice } from "@/lib/customer-invoices";
import { buildForecast } from "@/lib/forecast";
import { addDays, daysBetween, formatDate, monthKey, addMonths } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { findDuplicate } from "@/lib/duplicates";
import type { ChangeOrder } from "@/lib/change-orders";
import type { Estimate } from "@/lib/estimates";
import type { BankAccount, Company, ExpectedPayment, Invoice, Job, RecurringCost } from "@/lib/types";

export type ExecutiveInput = {
  today: string;
  company: Company;
  accounts: BankAccount[];
  bills: Invoice[]; // supplier invoices (AP)
  payments: ExpectedPayment[];
  recurring: RecurringCost[];
  jobs: Job[];
  invoices: CustomerInvoice[]; // what we billed clients (AR)
  changeOrders: ChangeOrder[];
  estimates: Estimate[];
};

export type Alert = { tone: "danger" | "warning"; text: string; href: string };

const fm = (c: number) => formatMoney(c).replace(/\.00$/, "");
/** "Summit's", "Westbrook Builders'" */
const possessive = (name: string) => (name.endsWith("s") ? `${name}'` : `${name}'s`);

/** 1. Cash: today, the low point in the next 13 weeks, weeks of payroll. */
export function cashOutlook(i: ExecutiveInput) {
  const cash = cashOnHandCents(i.company, i.accounts);
  const weekly = weeklyPayrollCents(i.recurring);
  const weeks = buildForecast({
    today: i.today,
    startingCashCents: cash.cents,
    minCashCents: i.company.minCashCents,
    payments: i.payments,
    recurring: i.recurring,
    invoices: i.bills,
  });
  const low = weeks.reduce((m, w) => (w.endingCents < m.endingCents ? w : m), weeks[0]);
  // The biggest money coming in before (or in) the low week: the one to chase
  const chase = i.payments
    .filter((p) => !p.received && p.expectedDate <= low.end)
    .sort((a, b) => b.amountCents - a.amountCents)[0];
  const below = low.endingCents < i.company.minCashCents;
  const headline = below
    ? `Cash dips to ${fm(low.endingCents)} the week of ${formatDate(low.start)}, below your ${fm(i.company.minCashCents)} minimum.${chase ? ` Collect ${possessive(chase.customer)} ${fm(chase.amountCents)} to stay safe.` : ""}`
    : `Cash stays above your ${fm(i.company.minCashCents)} minimum for the next 13 weeks. Lowest point: ${fm(low.endingCents)} the week of ${formatDate(low.start)}.`;
  return {
    cashCents: cash.cents,
    cashSource: cash.source,
    weeksOfPayroll: weekly > 0 ? Math.round((cash.cents / weekly) * 10) / 10 : null,
    lowCents: low.endingCents,
    lowWeek: low.start,
    minCashCents: i.company.minCashCents,
    below,
    series: weeks.map((w) => ({ start: w.start, endingCents: w.endingCents })),
    headline,
  };
}

const BUCKETS = ["Current", "1-30 days", "31-60 days", "61-90 days", "90+ days"] as const;
function bucket(daysLate: number) {
  return daysLate <= 0 ? 0 : daysLate <= 30 ? 1 : daysLate <= 60 ? 2 : daysLate <= 90 ? 3 : 4;
}

/** 2. Money in (receivables by age, retention) and money out (bills due, discounts, finance charges). */
export function moneyInOut(i: ExecutiveInput) {
  const aging = BUCKETS.map((label) => ({ label, cents: 0 }));
  const byClient = new Map<string, number>();
  const add = (who: string, cents: number, due: string | null) => {
    const late = due ? daysBetween(due, i.today) : 0;
    aging[bucket(late)].cents += cents;
    if (late > 0) byClient.set(who, (byClient.get(who) ?? 0) + cents);
  };
  for (const inv of i.invoices) if (inv.status === "sent") add(inv.billToName ?? "Client", invoiceTotals(inv).amountDueCents, inv.dueDate);
  // Expected payments typed in by hand (not from a Payvio invoice)
  for (const p of i.payments) if (!p.received && !p.customerInvoiceId) add(p.customer, p.amountCents, p.expectedDate);
  const receivableCents = aging.reduce((t, b) => t + b.cents, 0);
  const overdueCents = receivableCents - aging[0].cents;
  const retentionCents = i.invoices
    .filter((v) => v.status === "sent" || v.status === "paid")
    .reduce((t, v) => t + invoiceTotals(v).retentionCents, 0);
  const latePayers = [...byClient.entries()].map(([name, cents]) => ({ name, cents })).sort((a, b) => b.cents - a.cents).slice(0, 5);

  const in14 = addDays(i.today, 14);
  const open = i.bills.filter(isOpenPayable);
  const due14Cents = open.filter((b) => (b.dueDate ?? b.invoiceDate ?? i.today) <= in14).reduce((t, b) => t + b.totalCents, 0);
  const overdueBillsCents = open.filter((b) => b.dueDate && b.dueDate < i.today).reduce((t, b) => t + b.totalCents, 0);
  const discounts = expiringDiscounts(i.bills, 14, i.today);
  const discountSavingsCents = discounts.reduce((t, b) => t + Math.round((b.totalCents * (b.discountPercent ?? 0)) / 100), 0);
  const yearStart = `${i.today.slice(0, 4)}-01-01`;
  const financeChargesCents = i.bills
    .filter((b) => b.isFinanceCharge && isCosted(b) && (b.invoiceDate ?? "") >= yearStart)
    .reduce((t, b) => t + b.totalCents, 0);

  const headline =
    overdueCents > 0
      ? `${fm(overdueCents)} is past due${latePayers[0] ? `, most from ${latePayers[0].name} (${fm(latePayers[0].cents)})` : ""}. ${fm(due14Cents)} of bills are due in the next 2 weeks.`
      : `No customer payments are late. ${fm(due14Cents)} of bills are due in the next 2 weeks.`;
  return { aging, receivableCents, overdueCents, retentionCents, latePayers, due14Cents, overdueBillsCents, discountCount: discounts.length, discountSavingsCents, financeChargesCents, headline };
}

export type JobHealth = {
  id: string;
  name: string;
  contractCents: number;
  billedCents: number;
  billedPercent: number;
  costCents: number;
  marginPercent: number | null; // gross margin on what's been billed so far
  leftToBillCents: number;
  flag: "red" | "yellow" | "green";
  reason: string;
};

/** 3. Job profitability, worst first. Red: costs are ahead of billing. Yellow: margin below target. */
export function jobHealth(i: ExecutiveInput): JobHealth[] {
  const target = executiveConfig.targetMarginPercent;
  return i.jobs
    .filter((j) => !j.archived)
    .map((j) => {
      const billedCents = i.invoices
        .filter((v) => v.jobId === j.id && (v.status === "sent" || v.status === "paid"))
        .reduce((t, v) => t + invoiceTotals(v).subtotalCents, 0);
      const costCents = jobCostSummary(j, i.bills).totalCents;
      const marginPercent = billedCents > 0 ? Math.round(((billedCents - costCents) / billedCents) * 1000) / 10 : null;
      const billedPercent = j.contractCents > 0 ? Math.round((billedCents / j.contractCents) * 100) : 0;
      let flag: JobHealth["flag"] = "green";
      let reason = "On track";
      if (costCents > billedCents && costCents > 0) {
        flag = "red";
        reason = billedCents === 0 ? "Costs but nothing billed yet" : "Costs are ahead of billing";
      } else if (marginPercent !== null && marginPercent < target) {
        flag = "yellow";
        reason = `Margin below ${target}% target`;
      } else if (billedCents === 0) reason = "Not billed yet";
      return { id: j.id, name: j.name, contractCents: j.contractCents, billedCents, billedPercent, costCents, marginPercent, leftToBillCents: Math.max(j.contractCents - billedCents, 0), flag, reason };
    })
    .sort((a, b) => {
      const rank = { red: 0, yellow: 1, green: 2 };
      return rank[a.flag] - rank[b.flag] || (a.marginPercent ?? 999) - (b.marginPercent ?? 999);
    });
}

/** 4. Pipeline: estimates out, win rate, change orders waiting, backlog. */
export function pipeline(i: ExecutiveInput, jobs: JobHealth[]) {
  const yearAgo = addMonths(i.today, -12);
  const waiting = i.estimates.filter((e) => e.status === "sent" && !(e.expiresOn && e.expiresOn < i.today));
  const decided = i.estimates.filter((e) => (e.status === "accepted" || e.status === "declined") && (e.acceptedAt ?? e.declinedAt ?? "").slice(0, 10) >= yearAgo);
  const won = decided.filter((e) => e.status === "accepted");
  const cosWaiting = i.changeOrders.filter((c) => c.status === "sent");
  const backlogCents = jobs.reduce((t, j) => t + j.leftToBillCents, 0);
  const monthlyPayroll = (weeklyPayrollCents(i.recurring) * 52) / 12;
  const backlogMonths = monthlyPayroll > 0 ? Math.round((backlogCents / monthlyPayroll) * 10) / 10 : null;
  const winRate = decided.length ? Math.round((won.length / decided.length) * 100) : null;
  const headline = `${fm(backlogCents)} of signed work is left to bill${backlogMonths !== null ? ` (about ${backlogMonths} months of payroll)` : ""}. ${fm(cosWaiting.reduce((t, c) => t + c.amountCents, 0))} of change orders are waiting for the client.`;
  return {
    estimatesWaitingCount: waiting.length,
    estimatesWaitingCents: waiting.reduce((t, e) => t + e.amountCents, 0),
    winRate,
    wonCents: won.reduce((t, e) => t + e.amountCents, 0),
    changeOrdersWaitingCount: cosWaiting.length,
    changeOrdersWaitingCents: cosWaiting.reduce((t, c) => t + c.amountCents, 0),
    backlogCents,
    backlogMonths,
    headline,
  };
}

/** 5. Trends: billed vs costs per month, gross margin %, average days to get paid. */
export function trends(i: ExecutiveInput) {
  const months = Array.from({ length: executiveConfig.trendMonths }, (_, k) => monthKey(addMonths(i.today, k - executiveConfig.trendMonths + 1)));
  const rows = months.map((month) => {
    const billedCents = i.invoices
      .filter((v) => (v.status === "sent" || v.status === "paid") && monthKey(v.issueDate) === month)
      .reduce((t, v) => t + invoiceTotals(v).subtotalCents, 0);
    const costCents = i.bills.filter((b) => isCosted(b) && b.invoiceDate && monthKey(b.invoiceDate) === month).reduce((t, b) => t + b.totalCents, 0);
    return { month, billedCents, costCents, marginPercent: billedCents > 0 ? Math.round(((billedCents - costCents) / billedCents) * 100) : null };
  });
  const paid = i.invoices.filter((v) => v.status === "paid" && v.paidAt);
  const daysToPay = paid.length ? Math.round(paid.reduce((t, v) => t + daysBetween(v.issueDate, v.paidAt!), 0) / paid.length) : null;
  return { rows, daysToPay };
}

/** Today's to-do list for the owner: the few things that need attention, most urgent first. */
export function attention(i: ExecutiveInput, cash: ReturnType<typeof cashOutlook>, money: ReturnType<typeof moneyInOut>, jobs: JobHealth[]): Alert[] {
  const out: Alert[] = [];
  if (cash.below) out.push({ tone: "danger", text: cash.headline, href: "/forecast" });
  if (money.latePayers[0]) out.push({ tone: "danger", text: `Call ${money.latePayers[0].name}: ${fm(money.latePayers[0].cents)} past due.`, href: "/billing" });
  for (const j of jobs.filter((x) => x.flag === "red").slice(0, 2))
    out.push({ tone: "danger", text: `${j.name}: ${j.reason.toLowerCase()} (${fm(j.costCents)} spent, ${fm(j.billedCents)} billed).`, href: `/jobs/${j.id}/contract` });
  const stale = i.changeOrders.filter((c) => c.status === "sent" && c.sentAt && daysBetween(c.sentAt.slice(0, 10), i.today) > executiveConfig.staleChangeOrderDays);
  for (const c of stale.slice(0, 2)) {
    const job = i.jobs.find((j) => j.id === c.jobId);
    out.push({ tone: "warning", text: `Change order "${c.title}"${job ? ` on ${job.name}` : ""} (${fm(c.amountCents)}) has waited ${daysBetween(c.sentAt!.slice(0, 10), i.today)} days for approval.`, href: `/jobs/${c.jobId}/change-orders/${c.id}` });
  }
  const soon = addDays(i.today, executiveConfig.estimateExpiryWarningDays);
  for (const e of i.estimates.filter((x) => x.status === "sent" && x.expiresOn && x.expiresOn >= i.today && x.expiresOn <= soon).slice(0, 2))
    out.push({ tone: "warning", text: `Estimate "${e.name}" (${fm(e.amountCents)}) expires ${formatDate(e.expiresOn)}. Follow up with the client.`, href: `/jobs/${e.jobId}/estimates/${e.id}` });
  const dups = i.bills.filter((b) => b.status !== "Paid" && b.status !== "Disputed" && findDuplicate(b, i.bills));
  if (dups.length)
    out.push({
      tone: "danger",
      text: `${dups.length} possible duplicate supplier invoice${dups.length === 1 ? "" : "s"} (${fm(dups.reduce((t, b) => t + b.totalCents, 0))}). Check before anyone pays twice.`,
      href: "/inbox",
    });
  if (money.discountCount) out.push({ tone: "warning", text: `Save ${fm(money.discountSavingsCents)} by paying ${money.discountCount} bill${money.discountCount === 1 ? "" : "s"} early.`, href: "/inbox" });
  const overdueInv = i.invoices.filter((v) => v.status === "sent" && v.dueDate && v.dueDate < i.today && !v.viewedAt);
  if (overdueInv[0]) out.push({ tone: "warning", text: `Invoice ${invoiceLabel(overdueInv[0].number)} to ${overdueInv[0].billToName} is overdue and was never opened. Resend it.`, href: `/jobs/${overdueInv[0].jobId}/invoices/${overdueInv[0].id}` });
  return out.slice(0, 6);
}

export function executiveSummary(i: ExecutiveInput) {
  const cash = cashOutlook(i);
  const money = moneyInOut(i);
  const jobs = jobHealth(i);
  return { cash, money, jobs, pipeline: pipeline(i, jobs), trends: trends(i), alerts: attention(i, cash, money, jobs) };
}
