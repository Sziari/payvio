"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function JobSectionNav({ jobId, invoiceCount, billCount, changeOrderCount, estimateCount }: { jobId: string; invoiceCount: number; billCount: number; changeOrderCount: number; estimateCount: number }) {
  const pathname = usePathname();
  const base = `/jobs/${jobId}`;
  const items: { href: string; label: string; sub?: string; icon?: React.ReactNode; count?: number; active: boolean }[] = [
    { href: base, label: "Overview", active: pathname === base },
    { href: `${base}/estimates`, label: "Estimates", count: estimateCount, active: pathname.startsWith(`${base}/estimates`) },
    { href: `${base}/contract`, label: "Prime contract", active: pathname.startsWith(`${base}/contract`) },
    {
      href: `${base}/change-orders`,
      label: "Client change orders",
      count: changeOrderCount,
      active: pathname.startsWith(`${base}/change-orders`),
    },
    {
      href: `${base}/bills`,
      label: "Supplier bills",
      sub: "Money out",
      icon: <ArrowUpRight className="size-3.5 text-danger" />,
      count: billCount,
      active: pathname.startsWith(`${base}/bills`),
    },
    {
      href: `${base}/invoices`,
      label: "Customer invoices",
      sub: "Money in",
      icon: <ArrowDownLeft className="size-3.5 text-success" />,
      count: invoiceCount,
      active: pathname.startsWith(`${base}/invoices`),
    },
    { href: `${base}/edit`, label: "Job details", active: pathname === `${base}/edit` },
  ];
  return (
    <nav className="mt-6 flex gap-1 overflow-x-auto border-t border-border pt-4 lg:flex-col">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          className={cn(
            "flex items-center justify-between whitespace-nowrap rounded-xl px-3 py-2.5 text-[15px] font-medium text-muted hover:bg-surface-2 hover:text-text",
            i.active && "bg-surface-2 font-semibold text-text",
          )}
        >
          <span>
            {i.label}
            {i.sub && (
              <span className="mt-0.5 flex items-center gap-1 text-xs font-normal text-muted">
                {i.icon} {i.sub}
              </span>
            )}
          </span>
          {i.count ? <span className="ml-2 rounded-full bg-surface px-2 text-xs text-muted ring-1 ring-border">{i.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
