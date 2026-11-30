import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, Inbox, TrendingDown } from "lucide-react";
import { formatShortDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

type Props = {
  greetingName: string;
  cashCents: number;
  weeksOfPayroll: number | null;
  inboxCount: number;
  lowWeek: { start: string; endingCents: number } | null;
  overBudgetJobs: { id: string; name: string }[];
  arOverdueCents: number;
};

function greeting() {
  // Most customers are in California; greet by Pacific time
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "America/Los_Angeles" }).format(new Date()),
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** The dashboard in one glance: plain sentences, then the few things that need attention. */
export function TodaySummary(p: Props) {
  const weeks = p.weeksOfPayroll === null ? null : Math.round(p.weeksOfPayroll * 2) / 2;
  const actions: { tone: "accent" | "danger"; icon: typeof Inbox; text: string; href: string; cta: string }[] = [];
  if (p.inboxCount > 0) {
    actions.push({
      tone: "accent",
      icon: Inbox,
      text: `${p.inboxCount} supplier invoice${p.inboxCount === 1 ? "" : "s"} waiting for review`,
      href: "/inbox",
      cta: "Review",
    });
  }
  if (p.lowWeek) {
    actions.push({
      tone: "danger",
      icon: TrendingDown,
      text: `Cash gets tight the week of ${formatShortDate(p.lowWeek.start)} (${formatMoney(p.lowWeek.endingCents)})`,
      href: "/forecast",
      cta: "See forecast",
    });
  }
  if (p.overBudgetJobs.length > 0) {
    actions.push({
      tone: "danger",
      icon: AlertTriangle,
      text:
        p.overBudgetJobs.length === 1
          ? `${p.overBudgetJobs[0].name} is over budget`
          : `${p.overBudgetJobs.length} jobs are over budget`,
      href: p.overBudgetJobs.length === 1 ? `/jobs/${p.overBudgetJobs[0].id}` : "/jobs",
      cta: "View",
    });
  }
  if (p.arOverdueCents > 0) {
    actions.push({
      tone: "accent",
      icon: AlertTriangle,
      text: `${formatMoney(p.arOverdueCents)} from customers is past due`,
      href: "/forecast",
      cta: "Follow up",
    });
  }

  return (
    <section className="mb-8">
      <h1 className="text-[2rem] font-bold leading-tight tracking-tight">
        {greeting()}, {p.greetingName}
      </h1>
      <p className="mt-2 max-w-3xl text-lg leading-relaxed text-muted">
        You have <strong className="font-semibold text-text">{formatMoney(p.cashCents)}</strong> in the bank
        {weeks !== null && (
          <>
            , about <strong className="font-semibold text-text">{weeks} weeks</strong> of payroll
          </>
        )}
        .{" "}
        {actions.length === 0
          ? "Nothing needs your attention right now."
          : `${actions.length} thing${actions.length === 1 ? " needs" : "s need"} your attention.`}
      </p>

      {actions.length > 0 ? (
        <ul className="mt-5 grid gap-3 md:grid-cols-2">
          {actions.map((a) => (
            <li key={a.text}>
              <Link
                href={a.href}
                className="group flex items-center gap-3 rounded-2xl border border-border/80 bg-surface p-4 shadow-card transition-shadow hover:shadow-md"
              >
                <span
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-xl",
                    a.tone === "danger" ? "bg-danger/10 text-danger" : "bg-accent/15 text-amber-700 dark:text-accent",
                  )}
                >
                  <a.icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1 text-[15px] font-medium">{a.text}</span>
                <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-primary dark:text-white">
                  {a.cta} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-success/10 px-3 py-1.5 text-sm font-medium text-success">
          <CheckCircle2 className="size-4" /> All caught up
        </p>
      )}
    </section>
  );
}
