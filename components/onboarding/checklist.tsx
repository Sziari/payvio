"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, ChevronRight, Circle, X } from "lucide-react";
import { brand } from "@/config/brand";
import { Card } from "@/components/ui";
import { cn } from "@/lib/utils";

export type ChecklistItem = { key: string; title: string; detail: string; href: string; done: boolean };

/** "Get started" steps for a new company. Ticks itself off; can be hidden once the basics are done. */
export function GetStartedChecklist({ items, companyId }: { items: ChecklistItem[]; companyId: string }) {
  const storageKey = `payvio:checklist-hidden:${companyId}`;
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(storageKey) === "1");
    } catch {}
  }, [storageKey]);

  const done = items.filter((i) => i.done).length;
  if (hidden || done === items.length) return null;
  const next = items.find((i) => !i.done);

  return (
    <Card className="mb-6 overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <p className="font-semibold">Get started with {brand.name}</p>
          <p className="text-sm text-muted">
            {done} of {items.length} done
            {next && <> · Next: {next.title.toLowerCase()}</>}
          </p>
        </div>
        <button
          onClick={() => {
            setHidden(true);
            try {
              localStorage.setItem(storageKey, "1");
            } catch {}
          }}
          className="rounded p-1 text-muted hover:bg-surface-2 hover:text-text"
          aria-label="Hide getting started list"
          title="Hide"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="h-1.5 bg-surface-2">
        <div className="h-full bg-success transition-all" style={{ width: `${(done / items.length) * 100}%` }} />
      </div>
      <ul className="divide-y divide-border">
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              className={cn("flex items-center gap-3 px-4 py-3 hover:bg-surface-2", item === next && "bg-accent/5")}
            >
              {item.done ? (
                <CheckCircle2 className="size-5 shrink-0 text-success" />
              ) : (
                <Circle className="size-5 shrink-0 text-muted" />
              )}
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm font-medium", item.done && "text-muted line-through")}>{item.title}</span>
                {!item.done && <span className="block text-xs text-muted">{item.detail}</span>}
              </span>
              {!item.done && <ChevronRight className="size-4 shrink-0 text-muted" />}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
