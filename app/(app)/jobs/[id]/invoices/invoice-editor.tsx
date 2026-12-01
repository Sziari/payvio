"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Card, CardHeader, Field, Input, Notice, Textarea } from "@/components/ui";
import { invoiceTotals, progressTable } from "@/lib/customer-invoices";
import { centsToInput, formatMoney, toCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { saveCustomerInvoice, type CustomerInvoiceForm } from "@/app/(app)/billing/actions";

export function InvoiceEditor({
  jobId,
  invoiceId,
  initial,
  numberLabel,
  previous,
}: {
  jobId: string;
  invoiceId: string | null;
  initial: CustomerInvoiceForm;
  numberLabel: string;
  previous: Record<string, number>; // billed on earlier invoices, by line key
}) {
  const router = useRouter();
  const [f, setF] = useState<CustomerInvoiceForm>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof CustomerInvoiceForm>(k: K, v: CustomerInvoiceForm[K]) => setF((p) => ({ ...p, [k]: v }));
  const setLine = (i: number, patch: Partial<CustomerInvoiceForm["lines"][number]>) =>
    set("lines", f.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  // Live schedule-of-values math while typing
  const items = f.lines.map((l) => ({
    key: l.key,
    description: l.description,
    scheduledValueCents: toCents(l.scheduledValue) ?? 0,
    amountCents: toCents(l.amount) ?? 0,
    retentionPercent: l.retention.trim() === "" ? null : Number(l.retention) || 0,
  }));
  const progress = progressTable({ lineItems: items }, previous);
  const totals = invoiceTotals({
    lineItems: items,
    taxCents: toCents(f.tax) ?? 0,
    retentionPercent: Number(f.retentionPercent) || 0,
  });
  /** Typing a % complete (to date) sets this period's amount. */
  const setPercent = (i: number, value: string) => {
    const p = Number(value);
    if (value.trim() === "" || !Number.isFinite(p)) return setLine(i, { amount: "" });
    const sched = items[i].scheduledValueCents;
    const prev = progress.rows[i].previousCents;
    const cents = Math.round((sched * Math.min(Math.max(p, 0), 100)) / 100) - prev;
    setLine(i, { amount: centsToInput(Math.max(cents, 0)) });
  };
  const newLine = () => ({ key: crypto.randomUUID().slice(0, 18), description: "", scheduledValue: "", amount: "", retention: "" });

  const save = () =>
    start(async () => {
      setError(null);
      const r = await saveCustomerInvoice(invoiceId, jobId, f);
      if (!r.ok) setError(r.error);
      else router.push(`/jobs/${jobId}/invoices/${r.id}`);
    });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title={`Invoice ${numberLabel}`} description="Who it's for and when it's due." />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Bill to (client or GC)">
            <Input value={f.billToName} onChange={(e) => set("billToName", e.target.value)} placeholder="Summit General Contractors" />
          </Field>
          <Field label="Client email" hint="Where the invoice is sent.">
            <Input type="email" value={f.billToEmail} onChange={(e) => set("billToEmail", e.target.value)} placeholder="ap@client.com" />
          </Field>
          <Field label="Client address" className="sm:col-span-2">
            <Textarea rows={2} value={f.billToAddress} onChange={(e) => set("billToAddress", e.target.value)} />
          </Field>
          <Field label="Invoice date">
            <Input type="date" value={f.issueDate} onChange={(e) => set("issueDate", e.target.value)} />
          </Field>
          <Field label="Due date">
            <Input type="date" value={f.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
          </Field>
          <Field label="PO / subcontract number" hint="Optional. GCs often need this to pay.">
            <Input value={f.poNumber} onChange={(e) => set("poNumber", e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Schedule of values"
          description="Each line's contract value, and what was completed this period. Earlier invoices on this job fill in Previously billed."
          action={
            <Button variant="ghost" size="sm" onClick={() => set("lines", [...f.lines, newLine()])}>
              <Plus /> Add line
            </Button>
          }
        />
        <div className="hidden grid-cols-[repeat(6,minmax(0,1fr))_36px] gap-3 border-b border-border/70 bg-surface-2/60 px-5 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted lg:grid">
          <span className="text-right">Scheduled value</span>
          <span className="text-right">Prev. billed</span>
          <span className="text-right">This period ($)</span>
          <span className="text-right">% done</span>
          <span className="text-right" title="Blank uses the invoice's retention %">Ret. %</span>
          <span className="text-right">Balance</span>
          <span />
        </div>
        <div className="divide-y divide-border/70">
          {f.lines.map((l, i) => {
            const row = progress.rows[i];
            const locked = row.previousCents !== 0; // billed before: can't be removed
            return (
              <div key={l.key || `row-${i}`} className="grid grid-cols-2 gap-3 px-5 py-3 lg:grid-cols-[repeat(6,minmax(0,1fr))_36px] lg:items-center">
                <Input
                  className="col-span-2 font-medium lg:col-span-full"
                  aria-label="Description"
                  placeholder="Description, e.g. Mobilization, Foundations, Slab on grade"
                  value={l.description}
                  onChange={(e) => setLine(i, { description: e.target.value })}
                />
                <label className="text-xs text-muted lg:contents">
                  <span className="lg:hidden">Scheduled value</span>
                  <Input className="text-right" inputMode="decimal" placeholder="0.00" value={l.scheduledValue} onChange={(e) => setLine(i, { scheduledValue: e.target.value })} />
                </label>
                <p className="tabular self-center text-right text-sm text-muted">
                  <span className="float-left text-xs lg:hidden">Prev. billed</span>
                  {row.previousCents ? formatMoney(row.previousCents) : "-"}
                </p>
                <label className="text-xs text-muted lg:contents">
                  <span className="lg:hidden">This period ($)</span>
                  <Input className="text-right font-semibold text-text" inputMode="decimal" placeholder="0.00" value={l.amount} onChange={(e) => setLine(i, { amount: e.target.value })} />
                </label>
                <label className="text-xs text-muted lg:contents">
                  <span className="lg:hidden">% done (to date)</span>
                  <Input
                    className="text-right"
                    inputMode="decimal"
                    aria-label="Percent complete to date"
                    value={row.scheduledCents ? String(row.percent) : ""}
                    onChange={(e) => setPercent(i, e.target.value)}
                  />
                </label>
                <label className="col-span-2 flex items-center gap-2 text-xs text-muted lg:col-span-1">
                  <span className="shrink-0 lg:hidden">Retention % (blank = invoice %)</span>
                  <Input
                    className="text-right"
                    inputMode="decimal"
                    aria-label="Retention percent"
                    placeholder={f.retentionPercent || "0"}
                    value={l.retention}
                    onChange={(e) => setLine(i, { retention: e.target.value.replace(/[^\d.]/g, "") })}
                  />
                </label>
                <p className={cn("tabular col-span-2 self-center text-right text-sm lg:col-span-1", row.balanceCents < 0 && "font-semibold text-danger")}>
                  <span className="float-left text-xs text-muted lg:hidden">Balance to finish</span>
                  {formatMoney(row.balanceCents)}
                </p>
                <Button
                  variant="ghost"
                  size="icon"
                  className="hidden lg:inline-flex"
                  aria-label="Remove line"
                  title={locked ? "Billed on an earlier invoice, so it stays" : "Remove line"}
                  disabled={locked || f.lines.length <= 1}
                  onClick={() => set("lines", f.lines.filter((_, j) => j !== i))}
                >
                  <Trash2 />
                </Button>
              </div>
            );
          })}
          <div className="tabular grid grid-cols-2 gap-3 bg-surface-2/50 px-5 py-3 text-sm font-semibold lg:grid-cols-[repeat(6,minmax(0,1fr))_36px]">
            <span className="col-span-2 lg:col-span-full">Contract totals</span>
            <span className="text-right">{formatMoney(progress.totals.scheduledCents)}</span>
            <span className="text-right">{formatMoney(progress.totals.previousCents)}</span>
            <span className="text-right">{formatMoney(progress.totals.thisPeriodCents)}</span>
            <span className="text-right">{progress.totals.percent}%</span>
            <span className="hidden lg:block" />
            <span className="text-right">{formatMoney(progress.totals.balanceCents)}</span>
          </div>
        </div>
        <div className="grid gap-6 border-t border-border/70 p-5 sm:grid-cols-2">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Tax ($)">
              <Input inputMode="decimal" value={f.tax} onChange={(e) => set("tax", e.target.value)} placeholder="0.00" />
            </Field>
            <Field label="Retention (%)" hint="Held back by the GC until the job is done. Lines with their own Ret. % use that instead.">
              <Input inputMode="decimal" value={f.retentionPercent} onChange={(e) => set("retentionPercent", e.target.value)} placeholder="0" />
            </Field>
          </div>
          <dl className="tabular space-y-1.5 text-[15px]">
            <div className="flex justify-between"><dt className="text-muted">Completed to date</dt><dd>{formatMoney(progress.totals.toDateCents)}</dd></div>
            {progress.totals.previousCents !== 0 && (
              <div className="flex justify-between"><dt className="text-muted">Less previously billed</dt><dd>-{formatMoney(progress.totals.previousCents)}</dd></div>
            )}
            {totals.retentionCents !== 0 && (
              <div className="flex justify-between"><dt className="text-muted">Less retention</dt><dd>-{formatMoney(totals.retentionCents)}</dd></div>
            )}
            {totals.taxCents !== 0 && <div className="flex justify-between"><dt className="text-muted">Tax</dt><dd>{formatMoney(totals.taxCents)}</dd></div>}
            <div className="flex justify-between border-t border-border pt-2 text-lg font-bold"><dt>Invoice total</dt><dd>{formatMoney(totals.amountDueCents)}</dd></div>
          </dl>
        </div>
      </Card>

      <Card>
        <CardHeader title="Memo" description="Optional. Shown on the invoice, for example a thank-you or payment instructions." />
        <div className="p-5">
          <Textarea rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Thank you for your business." />
        </div>
      </Card>

      {error && <Notice tone="danger">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button size="lg" disabled={pending} onClick={save}>
          {pending ? "Saving..." : "Save draft"}
        </Button>
        <Link href={invoiceId ? `/jobs/${jobId}/invoices/${invoiceId}` : `/jobs/${jobId}/invoices`} className={"inline-flex h-12 items-center px-4 text-muted hover:text-text"}>
          Cancel
        </Link>
      </div>
    </div>
  );
}
