"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LogOut, Menu, Moon, Sun, X } from "lucide-react";
import { brand } from "@/config/brand";
import type { NavItem } from "@/config/navigation";
import { NavIcon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

export function Sidebar({
  items,
  companyName,
  companyLogo,
  userEmail,
  inboxCount,
  darkModeEnabled,
  signOut,
}: {
  items: NavItem[];
  companyName: string;
  companyLogo?: string | null;
  userEmail: string | null;
  inboxCount: number;
  darkModeEnabled: boolean;
  signOut?: () => Promise<void>;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const toggleTheme = () => {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {}
  };

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 px-3 py-2">
      <p className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted/80">Menu</p>
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text",
              active && "bg-primary/[0.07] font-semibold text-primary dark:bg-white/10 dark:text-white",
            )}
          >
            <NavIcon name={item.icon} className="size-[18px]" />
            <span className="flex-1">{item.label}</span>
            {item.href === "/inbox" && inboxCount > 0 && (
              <span className="min-w-6 rounded-full bg-accent px-2 py-0.5 text-center text-xs font-semibold text-black">{inboxCount}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="m-3 rounded-2xl border border-border bg-surface-2/70 p-3 text-xs text-muted">
      <div className="flex items-center gap-2.5">
        {companyLogo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={companyLogo} alt="" className="size-8 shrink-0 rounded-lg border border-border bg-white object-contain p-0.5" />
        ) : (
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-white">
            {companyName.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-text">{companyName}</span>
          {userEmail && <span className="block truncate">{userEmail}</span>}
        </span>
      </div>
      <div className="mt-2 flex gap-1">
        {darkModeEnabled && (
          <button
            onClick={toggleTheme}
            className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-surface hover:text-text"
            aria-label="Switch light or dark mode"
          >
            <Sun className="hidden size-3.5 dark:block" />
            <Moon className="size-3.5 dark:hidden" />
            Theme
          </button>
        )}
        {signOut && (
          <form action={signOut}>
            <button className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-surface hover:text-text">
              <LogOut className="size-3.5" /> Sign out
            </button>
          </form>
        )}
      </div>
    </div>
  );

  const logo = (
    <Link href="/dashboard" className="flex items-center gap-2.5 px-5 py-5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={brand.logo} alt="" className="size-8 rounded-lg" />
      <span className="text-lg font-bold tracking-tight text-text">{brand.name}</span>
    </Link>
  );

  return (
    <>
      {/* Phone: top bar + slide-out menu */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-border bg-surface/90 pr-2 backdrop-blur lg:hidden">
        {logo}
        <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-text" aria-label="Open menu">
          <Menu className="size-6" />
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-surface">
            <div className="flex items-center justify-between pr-2">
              {logo}
              <button onClick={() => setOpen(false)} className="p-2 text-muted" aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            {nav}
            {footer}
          </aside>
        </div>
      )}

      {/* Desktop: fixed sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-border bg-surface lg:flex">
        {logo}
        {nav}
        {footer}
      </aside>
    </>
  );
}
