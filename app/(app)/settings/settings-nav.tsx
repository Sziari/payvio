"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/settings/profile", label: "Profile" },
  { href: "/settings/business", label: "Business" },
  { href: "/settings/clients", label: "Clients" },
  { href: "/settings/team", label: "Your team" },
  { href: "/settings/connections", label: "Bank & QuickBooks" },
  { href: "/settings/email", label: "Invoice email" },
  { href: "/settings/approvals", label: "Approval rules" },
  { href: "/settings/subscriptions", label: "Subscriptions" },
];

export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:pb-0">
      {ITEMS.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          className={cn(
            "whitespace-nowrap rounded-xl px-3.5 py-2.5 text-[15px] font-medium text-muted hover:bg-surface-2 hover:text-text",
            pathname.startsWith(i.href) && "bg-surface-2 font-semibold text-text",
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
