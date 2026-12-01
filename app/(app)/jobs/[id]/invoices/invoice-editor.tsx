"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Card, CardHeader, Field, Input, Notice, Textarea } from "@/components/ui";
import { invoiceTotals, lineAmount } from "@/lib/customer-invoices";
import { formatMoney, toCents } from "@/lib/money";
import { saveCustomerInvoice, type CustomerInvoiceForm } from "@/app/(app)/billing/actions";

export function InvoiceEditor({
  jobId,
  invoiceId,
  initial,
  numberLabel,
}: {
  jobId: string;
  invoiceId: string | null;
  initial: CustomerInvoiceForm;
  numberLabel: string;
}) {
  const router = useRouter();
  const [f, setF] = useState<CustomerInvoiceForm>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof CustomerInvoiceForm>(k: K, v: CustomerInvoiceForm[K]) => setF((p) => ({ ...p, [k]: v }));
  const setLine = (i: number, patch: Partial<CustomerInvoiceForm["lines"][number]>) =>
    set("lines", f.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  // Live totals while typing
  const lines = f.lines.map((l) => {
    const q = l.quantity.trim() === "" ? 1 : Number(l.quantity);
    const unit = toCents(l.unitPrice) ?? 0;
    return { description: l.description, quantity: q, unitPriceCents: unit, amountCents: Number.isFinite(q) ? lineAmount(q, unit) : 0 };
  });
  const totals = invoiceTotals({
    lineItems: lines,
    taxCents: toCents(f.tax) ?? 0,
    retentionPercent: Number(f.retentionPercent) || 0,
  });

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
          title="Line items"
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => set("lines", [...f.lines, { description: "", quantity: "1", unitPrice: "" }])}
            >
              <Plus /> Add line
            </Button>
          }
        />
        <div className="hidden grid-cols-[1fr_90px_140px_130px_40px] gap-3 border-b border-border/70 bg-surface-2/60 px-5 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted sm:grid">
          <span>Description</span>
          <span className="text-right">Qty</span>
          <span className="text-right">Unit price</span>
          <span className="text-right">Amount</span>
          <span />
        </div>
        <div className="divide-y divide-border/70">
          {f.lines.map((l, i) => (
            <div key={i} className="grid grid-cols-[1fr_80px] gap-3 px-5 py-3 sm:grid-cols-[1fr_90px_140px_130px_40px] sm:items-center">
              <Input
                className="col-span-2 sm:col-span-1"
                placeholder="Work done, e.g. Slab on grade, level 2"
                value={l.description}
                onChange={(e) => setLine(i, { description: e.target.value })}
              />
              <Input className="text-right" inputMode="decimal" placeholder="1" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} />
              <Input className="text-right" inputMode="decimal" placeholder="0.00" value={l.unitPrice} onChange={(e) => setLine(i, { unitPrice: e.target.value })} />
              <span className="tabular hidden text-right font-medium sm:block">{formatMoney(lines[i].amountCents)}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Remove line"
                onClick={() => set("lines", f.lines.length > 1 ? f.lines.filter((_, j) => j !== i) : f.lines)}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
        <div className="grid gap-6 border-t border-border/70 p-5 sm:grid-cols-2">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Tax ($)">
              <Input inputMode="decimal" value={f.tax} onChange={(e) => set("tax", e.target.value)} placeholder="0.00" />
            </Field>
            <Field label="Retention (%)" hint="Held back by the GC until the job is done.">
              <Input inputMode="decimal" value={f.retentionPercent} onChange={(e) => set("retentionPercent", e.target.value)} placeholder="0" />
            </Field>
          </div>
          <dl className="tabular space-y-1.5 text-[15px]">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd>{formatMoney(totals.subtotalCents)}</dd></div>
            {totals.taxCents !== 0 && <div className="flex justify-between"><dt className="text-muted">Tax</dt><dd>{formatMoney(totals.taxCents)}</dd></div>}
            {totals.retentionCents !== 0 && (
              <div className="flex justify-between"><dt className="text-muted">Less retention</dt><dd>-{formatMoney(totals.retentionCents)}</dd></div>
            )}
            <div className="flex justify-between border-t border-border pt-2 text-lg font-bold"><dt>Amount due</dt><dd>{formatMoney(totals.amountDueCents)}</dd></div>
          </dl>
        </div>
      </Card>

      <Card>
        <CardHeader title="Notes for the client" description="Optional, for example payment instructions." />
        <div className="p-5">
          <Textarea rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Please make checks payable to..." />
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
