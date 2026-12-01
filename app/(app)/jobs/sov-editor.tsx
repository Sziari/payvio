"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { centsToInput, formatMoney, toCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { SovLine } from "@/lib/schedule-of-values";

type Row = { key: string; description: string; value: string; changeOrder: boolean };

const newKey = () => crypto.randomUUID().slice(0, 18);
export const toRows = (lines: SovLine[]): Row[] =>
  lines.map((l) => ({ key: l.key, description: l.description, value: centsToInput(l.scheduledValueCents), changeOrder: !!l.changeOrder }));

/**
 * Edit a job's schedule of values: one line per billable piece of work.
 * Sends the lines as JSON in a hidden "sov" field. Lines already billed can't be removed or set below what was billed.
 */
export function SovEditor({
  initial,
  billed,
  onTotal,
}: {
  initial: SovLine[];
  billed: Record<string, number>; // billed to date, by line key
  onTotal?: (cents: number, lines: number) => void;
}) {
  const [rows, setRows] = useState<Row[]>(() => (initial.length ? toRows(initial) : []));
  const update = (next: Row[]) => {
    setRows(next);
    const filled = next.filter((r) => r.description.trim() || r.value.trim());
    onTotal?.(filled.reduce((t, r) => t + (toCents(r.value) ?? 0), 0), filled.length);
  };
  const set = (i: number, patch: Partial<Row>) => update(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const total = rows.reduce((t, r) => t + (toCents(r.value) ?? 0), 0);
  const json = JSON.stringify(
    rows
      .filter((r) => r.description.trim() || r.value.trim())
      .map((r) => ({ key: r.key, description: r.description, scheduledValue: r.value, changeOrder: r.changeOrder })),
  );

  return (
    <div>
      <input type="hidden" name="sov" value={json} />
      {rows.length > 0 && (
        <div className="hidden grid-cols-[minmax(0,1fr)_160px_120px_36px] gap-3 border-b border-border/70 bg-surface-2/60 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted sm:grid">
          <span>Description</span>
          <span className="text-right">Scheduled value ($)</span>
          <span className="text-center">Change order</span>
          <span />
        </div>
      )}
      <div className="divide-y divide-border/70">
        {rows.map((r, i) => {
          const done = billed[r.key] ?? 0;
          return (
            <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_36px] gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_160px_120px_36px] sm:items-center">
              <div className="min-w-0">
                <Input aria-label="Description" placeholder="e.g. Mobilization, Foundations, Slab on grade" value={r.description} onChange={(e) => set(i, { description: e.target.value })} />
                {done !== 0 && <p className="mt-1 text-xs text-muted">Billed so far: {formatMoney(done)}</p>}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="sm:order-last"
                aria-label="Remove line"
                title={done ? "Billed on an invoice, so it stays" : "Remove line"}
                disabled={done !== 0}
                onClick={() => update(rows.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </Button>
              <Input
                aria-label="Scheduled value"
                className="col-span-2 text-right sm:col-span-1"
                inputMode="decimal"
                placeholder="0.00"
                value={r.value}
                onChange={(e) => set(i, { value: e.target.value })}
              />
              <label className="col-span-2 flex items-center gap-2 text-sm text-muted sm:col-span-1 sm:justify-center">
                <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={r.changeOrder} onChange={(e) => set(i, { changeOrder: e.target.checked })} />
                <span className="sm:sr-only">Change order</span>
              </label>
            </div>
          );
        })}
      </div>
      <div className={cn("flex flex-wrap items-center justify-between gap-3 px-4 py-3", rows.length > 0 && "border-t border-border/70 bg-surface-2/50")}>
        <Button type="button" variant="outline" size="sm" onClick={() => update([...rows, { key: newKey(), description: "", value: "", changeOrder: false }])}>
          <Plus /> Add line item
        </Button>
        {rows.length > 0 && (
          <p className="tabular text-sm font-semibold">
            Total <span className="ml-3 text-base">{formatMoney(total)}</span>
          </p>
        )}
      </div>
    </div>
  );
}
