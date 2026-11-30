import { CheckCircle2, FileText, Sparkles } from "lucide-react";

// Illustration of the product for the home page (static, made with HTML, not a screenshot).
export function HeroVisual() {
  const rows = [
    { inv: "INV 40817", job: "Riverside Medical", type: "Material", amt: "$12,480.22" },
    { inv: "INV 40822", job: "Oak St. Apartments", type: "Material", amt: "$3,915.06" },
    { inv: "INV 40830", job: "Riverside Medical", type: "Trucking", amt: "$1,140.00" },
  ];
  const points = [72, 78, 70, 61, 66, 54, 49, 58, 63, 57, 68, 74, 80];
  const max = 90;
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"} ${(i / (points.length - 1)) * 300} ${100 - (p / max) * 100}`).join(" ");

  return (
    <div className="relative mx-auto w-full max-w-xl" aria-hidden>
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-br from-accent/30 via-accent/5 to-transparent blur-2xl" />
      <div className="rounded-2xl border border-border bg-surface p-4 shadow-xl shadow-black/5">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <span className="size-2.5 rounded-full bg-danger/70" />
          <span className="size-2.5 rounded-full bg-accent/80" />
          <span className="size-2.5 rounded-full bg-success/70" />
          <span className="ml-2 text-xs text-muted">AP Inbox</span>
        </div>

        <div className="mt-3 flex items-center gap-3 rounded-lg bg-surface-2 p-3">
          <FileText className="size-8 shrink-0 text-muted" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">Supplier statement.pdf</p>
            <p className="flex items-center gap-1 text-xs text-muted">
              <Sparkles className="size-3 text-accent" /> Read by AI · 3 invoices found · statement page skipped
            </p>
          </div>
        </div>

        <ul className="mt-2 divide-y divide-border text-sm">
          {rows.map((r) => (
            <li key={r.inv} className="flex items-center gap-3 py-2.5">
              <CheckCircle2 className="size-4 shrink-0 text-success" />
              <span className="w-20 shrink-0 text-xs text-muted">{r.inv}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{r.job}</span>
              <span className="hidden rounded-full bg-primary/10 px-2 py-0.5 text-[11px] sm:inline">{r.type}</span>
              <span className="tabular shrink-0">{r.amt}</span>
            </li>
          ))}
        </ul>

        <div className="mt-3 rounded-lg border border-border p-3">
          <div className="flex items-baseline justify-between">
            <p className="text-xs font-medium">13-week cash forecast</p>
            <p className="text-xs text-muted">Lowest point: week 7</p>
          </div>
          <svg viewBox="0 0 300 100" className="mt-2 h-20 w-full" preserveAspectRatio="none">
            <line x1="0" x2="300" y1={100 - (50 / max) * 100} y2={100 - (50 / max) * 100} stroke="var(--brand-danger)" strokeDasharray="4 4" strokeWidth="1" />
            <path d={`${path} L 300 100 L 0 100 Z`} fill="var(--brand-accent)" opacity="0.12" />
            <path d={path} fill="none" stroke="var(--brand-primary)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
      </div>
    </div>
  );
}
