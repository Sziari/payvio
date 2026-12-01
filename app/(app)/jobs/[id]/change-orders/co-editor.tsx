"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { changeOrderConfig } from "@/config/change-orders";
import { Button, Card, CardHeader, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { changeOrderTotals, lineTotal } from "@/lib/change-orders";
import { centsToInput, formatMoney, toCents } from "@/lib/money";
import { saveChangeOrder, type ChangeOrderForm } from "./actions";

type Line = ChangeOrderForm["lines"][number];
const blankLine = (): Line => ({ description: "", unitCost: "", quantity: "1", unit: "ea", markup: String(changeOrderConfig.defaultMarkupPercent) });
const COLS = "grid-cols-[minmax(0,1fr)_110px_70px_80px_80px_110px_36px]";

export function ChangeOrderEditor({
  jobId,
  coId,
  numberLabel,
  initial,
  canApprove,
}: {
  jobId: string;
  coId: string | null;
  numberLabel: string;
  initial: ChangeOrderForm;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [f, setF] = useState<ChangeOrderForm>(initial.lines.length ? initial : { ...initial, lines: [blankLine()] });
  // The prime contract line follows the title and total until someone edits it
  const [sovEdited, setSovEdited] = useState(initial.sov.length > 0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const parsed = f.lines.map((l) => ({
    description: l.description,
    unitCostCents: toCents(l.unitCost) ?? 0,
    quantity: l.quantity.trim() === "" ? 1 : Number(l.quantity) || 0,
    unit: l.unit,
    markupPercent: Number(l.markup) || 0,
  }));
  const totals = changeOrderTotals(parsed);
  const sov = sovEdited ? f.sov : [{ description: f.title || "Change order", amount: centsToInput(totals.totalCents) }];

  const setLine = (i: number, patch: Partial<Line>) => setF((p) => ({ ...p, lines: p.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  const setSov = (next: ChangeOrderForm["sov"]) => {
    setSovEdited(true);
    setF((p) => ({ ...p, sov: next }));
  };

  const save = (mode: "draft" | "approve" | "email") =>
    start(async () => {
      setError(null);
      const r = await saveChangeOrder(coId, jobId, { ...f, sov: sovEdited ? f.sov : [] }, mode === "approve");
      if (!r.ok) return setError(r.error);
      router.push(`/jobs/${jobId}/change-orders/${r.id}${mode === "email" ? "?send=1" : ""}`);
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[1.6rem] font-bold tracking-tight">{coId ? `Edit change order ${numberLabel}` : "Create client change order"}</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" disabled={pending} onClick={() => save("draft")}>
            Save draft
          </Button>
          {canApprove && (
            <Button variant="outline" disabled={pending} onClick={() => save("approve")} title="The client already approved it (signed paper, email...)">
              Save as approved
            </Button>
          )}
          <Button variant="accent" disabled={pending} onClick={() => save("email")}>
            {pending ? "Saving..." : "Next: Review email"}
          </Button>
        </div>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}

      <Card>
        <CardHeader title="Basic info" />
        <div className="grid gap-4 p-5 sm:grid-cols-[160px_minmax(0,1fr)]">
          <Field label="Number">
            <p className="tabular flex h-11 items-center rounded-xl bg-surface-2 px-3.5 font-semibold">{numberLabel}</p>
          </Field>
          <Field label="Title">
            <Input autoFocus={!coId} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Add 4 bollards at the accessible stall" />
          </Field>
          <Field label="Scope of work" className="sm:col-span-2" hint="What's being added or changed, in plain words. The client sees this.">
            <Textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Furnish and install 4 steel bollards, 6 in. diameter, set in concrete, painted yellow." />
          </Field>
          <Field label="Schedule impact (days)" hint="Optional. Extra working days this adds.">
            <Input inputMode="numeric" value={f.daysAdded} onChange={(e) => setF({ ...f, daysAdded: e.target.value.replace(/[^\d-]/g, "") })} placeholder="0" />
          </Field>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title="Line items" description="Your cost for each item, plus markup. The client sees the totals with markup." />
        <div className={`hidden ${COLS} gap-2 border-b border-border/70 bg-surface-2/60 px-5 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted lg:grid`}>
          <span>Description</span>
          <span className="text-right">Unit cost</span>
          <span className="text-right">Qty</span>
          <span>Unit</span>
          <span className="text-right">Markup %</span>
          <span className="text-right">Total</span>
          <span />
        </div>
        <div className="divide-y divide-border/70">
          {f.lines.map((l, i) => (
            <div key={i} className="grid grid-cols-3 gap-2 px-5 py-3 lg:grid-cols-[minmax(0,1fr)_110px_70px_80px_80px_110px_36px] lg:items-center">
              <Input className="col-span-3 lg:col-span-1" aria-label="Description" placeholder="Item or task" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} />
              <Input aria-label="Unit cost" className="text-right" inputMode="decimal" placeholder="$0" value={l.unitCost} onChange={(e) => setLine(i, { unitCost: e.target.value })} />
              <Input aria-label="Quantity" className="text-right" inputMode="decimal" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} />
              <Select aria-label="Unit" value={l.unit} onChange={(e) => setLine(i, { unit: e.target.value })}>
                {changeOrderConfig.units.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </Select>
              <Input aria-label="Markup percent" className="text-right" inputMode="decimal" value={l.markup} onChange={(e) => setLine(i, { markup: e.target.value })} />
              <p className="tabular self-center text-right font-semibold">{formatMoney(lineTotal(parsed[i]))}</p>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Remove line"
                disabled={f.lines.length <= 1}
                onClick={() => setF((p) => ({ ...p, lines: p.lines.filter((_, j) => j !== i) }))}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-border/70 bg-surface-2/40 px-5 py-4">
          <Button variant="ghost" size="sm" onClick={() => setF((p) => ({ ...p, lines: [...p.lines, blankLine()] }))}>
            <Plus /> Add item
          </Button>
          <dl className="tabular flex gap-8 text-right">
            <div>
              <dt className="text-sm text-muted">Cost</dt>
              <dd className="mt-0.5 font-semibold">{formatMoney(totals.costCents)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Profit margin</dt>
              <dd className="mt-0.5 font-semibold">{totals.marginPercent === null ? "--" : `${totals.marginPercent}%`}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Change order total</dt>
              <dd className="mt-0.5 text-lg font-bold">{formatMoney(totals.totalCents)}</dd>
            </div>
          </dl>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader
          title="Add to prime contract upon approval"
          description="When the client approves, these lines join the job's schedule of values so you can bill them. They must add up to the change order total."
        />
        <div className="hidden grid-cols-[minmax(0,1fr)_140px_70px_36px] gap-2 border-b border-border/70 bg-surface-2/60 px-5 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted sm:grid">
          <span>Description</span>
          <span className="text-right">Amount</span>
          <span className="text-right">%</span>
          <span />
        </div>
        <div className="divide-y divide-border/70">
          {sov.map((s, i) => {
            const cents = toCents(s.amount) ?? 0;
            return (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_110px] gap-2 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_140px_70px_36px] sm:items-center">
                <Input aria-label="Prime contract line" value={s.description} onChange={(e) => setSov(sov.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                <Input aria-label="Amount" className="text-right" inputMode="decimal" value={s.amount} onChange={(e) => setSov(sov.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                <p className="tabular hidden text-right text-sm text-muted sm:block">{totals.totalCents ? `${Math.round((cents / totals.totalCents) * 100)}%` : "-"}</p>
                <Button variant="ghost" size="icon" className="hidden sm:inline-flex" aria-label="Remove line" disabled={sov.length <= 1} onClick={() => setSov(sov.filter((_, j) => j !== i))}>
                  <Trash2 />
                </Button>
              </div>
            );
          })}
        </div>
        <div className="border-t border-border/70 px-5 py-3">
          <Button variant="ghost" size="sm" onClick={() => setSov([...sov, { description: "", amount: "" }])}>
            <Plus /> Add item
          </Button>
        </div>
      </Card>

      <Link href={`/jobs/${jobId}/change-orders`} className="inline-block text-sm text-muted hover:text-text">
        Cancel
      </Link>
    </div>
  );
}
