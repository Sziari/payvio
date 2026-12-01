"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function JobSectionNav({ jobId, invoiceCount }: { jobId: string; invoiceCount: number }) {
  const pathname = usePathname();
  const base = `/jobs/${jobId}`;
  const items = [
    { href: base, label: "Overview", active: pathname === base },
    { href: `${base}/invoices`, label: "Invoices", count: invoiceCount, active: pathname.startsWith(`${base}/invoices`) },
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
          {i.label}
          {i.count ? <span className="ml-2 rounded-full bg-surface px-2 text-xs text-muted ring-1 ring-border">{i.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
