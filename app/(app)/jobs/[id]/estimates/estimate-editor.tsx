"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ClipboardList, Eye, FileText, Paperclip, Plus, Trash2 } from "lucide-react";
import { estimateConfig } from "@/config/estimates";
import { Button, Card, CardHeader, Input, Notice, Select, Textarea } from "@/components/ui";
import { EstimateDocument } from "@/components/billing/estimate-document";
import { estimateTotals, paymentAmounts, priceRows, type EstimateFile, type EstimateRow } from "@/lib/estimates";
import { addDays, todayISO } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Company, Job } from "@/lib/types";
import { removeEstimateFileAction, saveEstimate, uploadEstimateFile, type EstimateForm } from "./actions";

type Row = EstimateForm["rows"][number];
const item = (): Row => ({ type: "item", description: "", unitCost: "", quantity: "1", unit: "ea", markup: String(estimateConfig.defaultMarkupPercent), percent: "" });
const group = (): Row => ({ type: "group", description: "", unitCost: "", quantity: "", unit: "", markup: "", percent: "" });
const fee = (): Row => ({ type: "fee", description: "", unitCost: "", quantity: "", unit: "", markup: "", percent: "" });

/** Lenient conversion for live totals and the preview (the server checks properly on save). */
function toRows(rows: Row[]): EstimateRow[] {
  return rows.map((r) =>
    r.type === "group"
      ? { type: "group", description: r.description || "Group" }
      : r.type === "fee"
        ? { type: "fee", description: r.description, percent: Number(r.percent) || 0 }
        : {
            type: "item",
            description: r.description,
            unitCostCents: toCents(r.unitCost) ?? 0,
            quantity: r.quantity.trim() === "" ? 1 : Number(r.quantity) || 0,
            unit: r.unit || null,
            markupPercent: Number(r.markup) || 0,
          },
  );
}

export function EstimateEditor({
  jobId,
  estId,
  numberLabel,
  number,
  initial,
  files,
  others,
  company,
  job,
  logoSrc,
  client,
}: {
  jobId: string;
  estId: string | null;
  numberLabel: string;
  number: number;
  initial: EstimateForm;
  files: EstimateFile[];
  others: { id: string; label: string; rows: Row[] }[];
  company: Company;
  job: Job;
  logoSrc: string | null;
  client: { name: string; address: string | null } | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"estimate" | "preview">("estimate");
  const [f, setF] = useState<EstimateForm>(initial.rows.length ? initial : { ...initial, rows: [item()] });
  const [filesOn, setFilesOn] = useState(files.length > 0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  const rows = toRows(f.rows);
  const priced = priceRows(rows);
  const totals = estimateTotals(rows);
  const set = <K extends keyof EstimateForm>(k: K, v: EstimateForm[K]) => setF((p) => ({ ...p, [k]: v }));
  const setRow = (i: number, patch: Partial<Row>) => set("rows", f.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= f.rows.length) return;
    const next = [...f.rows];
    [next[i], next[j]] = [next[j], next[i]];
    set("rows", next);
  };
  const paymentPct = Math.round(f.payments.reduce((t, p) => t + (Number(p.percent) || 0), 0) * 100) / 100;

  const save = (then: "stay" | "email") =>
    start(async () => {
      setError(null);
      const r = await saveEstimate(estId, jobId, f);
      if (!r.ok) return setError(r.error);
      if (then === "email") router.push(`/jobs/${jobId}/estimates/${r.id}?send=1`);
      else if (!estId) router.push(`/jobs/${jobId}/estimates/${r.id}/edit?saved=1`);
      else {
        setError(null);
        router.refresh();
      }
    });

  const upload = (file: File) =>
    start(async () => {
      if (!estId) return setError("Save the estimate first, then attach files.");
      const fd = new FormData();
      fd.append("file", file);
      const r = await uploadEstimateFile(estId, fd);
      if (!r.ok) setError(r.error);
      router.refresh();
    });

  const preview = {
    number,
    name: f.name || "Untitled estimate",
    status: "draft" as const,
    rows,
    paymentSchedule: f.paymentEnabled ? f.payments.map((p) => ({ description: p.description, percent: Number(p.percent) || 0 })) : null,
    summary: f.summaryEnabled ? f.summary : null,
    terms: f.termsEnabled ? f.terms : null,
    coverPage: f.coverPage,
    requireSignature: f.requireSignature,
    expiresOn: f.expiresEnabled && f.expiresOn ? f.expiresOn : null,
    files: filesOn ? files : [],
    acceptedAt: null,
    acceptedByName: null,
    declinedAt: null,
    declineReason: null,
    sentAt: null,
    format: f.format,
    createdAt: new Date().toISOString(),
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[1.6rem] font-bold tracking-tight">{estId ? `Edit estimate ${numberLabel}` : "Create estimate"}</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={pending} onClick={() => save("stay")}>
            {pending ? "Saving..." : "Save draft"}
          </Button>
          <Button variant="accent" disabled={pending} onClick={() => save("email")}>
            Next: Review email
          </Button>
        </div>
      </div>

      <div className="flex gap-1 border-b border-border" role="tablist">
        {(
          [
            ["estimate", "Estimate", ClipboardList],
            ["preview", "Preview", Eye],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn("-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-[15px] font-semibold", tab === k ? "border-text text-text" : "border-transparent text-muted hover:text-text")}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}

      {tab === "preview" ? (
        <>
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">Format estimate</h2>
            <p className="mt-0.5 text-sm text-muted">Choose what the client sees. Saved with the estimate.</p>
            <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted">Show/hide columns</p>
            <div className="mt-2 space-y-2.5">
              <FormatToggle label="Line items" checked disabled />
              <div className="space-y-2.5 pl-7">
                <FormatToggle label="Quantity" checked={f.format.quantity} onChange={(v) => set("format", { ...f.format, quantity: v })} />
                <FormatToggle label="Total" checked={f.format.total} onChange={(v) => set("format", { ...f.format, total: v })} />
                <div className="space-y-2.5 pl-7">
                  <FormatToggle label="Markup" checked={f.format.markup} disabled={!f.format.total} onChange={(v) => set("format", { ...f.format, markup: v })} />
                  <FormatToggle label="Unit price" checked={f.format.unitPrice} disabled={!f.format.total} onChange={(v) => set("format", { ...f.format, unitPrice: v })} />
                  <FormatToggle label="Sub-group pricing" checked={f.format.groupPricing} disabled={!f.format.total} onChange={(v) => set("format", { ...f.format, groupPricing: v })} />
                </div>
              </div>
            </div>
            <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-muted">Other settings</p>
            <div className="mt-2 space-y-2.5">
              <FormatToggle label="Show payment schedule" checked={f.format.paymentSchedule} disabled={!f.paymentEnabled} onChange={(v) => set("format", { ...f.format, paymentSchedule: v })} />
              <FormatToggle label="Show $0 items" checked={f.format.zeroItems} onChange={(v) => set("format", { ...f.format, zeroItems: v })} />
            </div>
            <p className="mt-4 text-xs text-muted">Press Save draft to keep these settings.</p>
          </Card>
          <Card className="overflow-hidden">
            <EstimateDocument est={preview} company={company} job={job} logoSrc={logoSrc} client={client} />
          </Card>
        </>
      ) : (
        <>
          <Card>
            <CardHeader title="Basic info" />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium">Number</span>
                <p className="tabular flex h-11 items-center rounded-xl bg-surface-2 px-3.5 font-semibold">{numberLabel}</p>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium">Name</span>
                <Input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder={job.name} />
              </label>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader
              title="Line items"
              action={
                others.length > 0 && (
                  <Select
                    aria-label="Copy from estimate"
                    className="h-9 w-auto text-sm font-semibold"
                    value=""
                    onChange={(e) => {
                      const o = others.find((x) => x.id === e.target.value);
                      if (o) set("rows", o.rows.map((r) => ({ ...r })));
                    }}
                  >
                    <option value="">Copy from estimate...</option>
                    {others.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                )
              }
            />
            <div className="hidden grid-cols-[28px_minmax(0,1fr)_100px_80px_76px_72px_110px_64px] gap-2 border-b border-border/70 bg-surface-2/60 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted lg:grid">
              <span />
              <span>Description</span>
              <span className="text-right">Unit cost</span>
              <span className="text-right">Qty</span>
              <span>Unit</span>
              <span className="text-right">Markup</span>
              <span className="text-right">Total</span>
              <span />
            </div>
            <div className="divide-y divide-border/70">
              {f.rows.map((r, i) => {
                const p = priced[i];
                const tools = (
                  <span className="flex justify-end">
                    <button type="button" aria-label="Move up" className="rounded p-1 text-muted hover:bg-surface-2 hover:text-text" onClick={() => move(i, -1)}>
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button type="button" aria-label="Move down" className="rounded p-1 text-muted hover:bg-surface-2 hover:text-text" onClick={() => move(i, 1)}>
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button type="button" aria-label="Remove line" className="rounded p-1 text-muted hover:bg-surface-2 hover:text-danger" onClick={() => set("rows", f.rows.filter((_, j) => j !== i))}>
                      <Trash2 className="size-3.5" />
                    </button>
                  </span>
                );
                if (r.type === "group")
                  return (
                    <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 bg-surface-2/40 px-4 py-2.5">
                      <Input aria-label="Group name" className="font-semibold" placeholder="Group name, e.g. Site work" value={r.description} onChange={(e) => setRow(i, { description: e.target.value })} />
                      {tools}
                    </div>
                  );
                if (r.type === "fee")
                  return (
                    <div key={i} className="grid grid-cols-[minmax(0,1fr)_90px] items-center gap-2 px-4 py-2.5 lg:grid-cols-[28px_minmax(0,1fr)_100px_80px_76px_72px_110px_64px]">
                      <span className="hidden text-xs text-muted lg:block">%</span>
                      <Input aria-label="Fee name" placeholder="Fee name, e.g. Bond, Insurance" value={r.description} onChange={(e) => setRow(i, { description: e.target.value })} className="lg:col-span-4" />
                      <Input aria-label="Fee percent" className="text-right" inputMode="decimal" placeholder="%" value={r.percent} onChange={(e) => setRow(i, { percent: e.target.value })} />
                      <p className="tabular text-right font-semibold">{formatMoney(p.totalCents)}</p>
                      {tools}
                    </div>
                  );
                return (
                  <div key={i} className="grid grid-cols-4 items-center gap-2 px-4 py-2.5 lg:grid-cols-[28px_minmax(0,1fr)_100px_80px_76px_72px_110px_64px]">
                    <span className="hidden text-xs text-muted lg:block">{f.rows.slice(0, i + 1).filter((x) => x.type === "item").length}</span>
                    <Input aria-label="Description" className="col-span-4 lg:col-span-1" placeholder="Item or task" value={r.description} onChange={(e) => setRow(i, { description: e.target.value })} />
                    <Input aria-label="Unit cost" className="text-right" inputMode="decimal" placeholder="$0" value={r.unitCost} onChange={(e) => setRow(i, { unitCost: e.target.value })} />
                    <Input aria-label="Quantity" className="text-right" inputMode="decimal" value={r.quantity} onChange={(e) => setRow(i, { quantity: e.target.value })} />
                    <Select aria-label="Unit" value={r.unit} onChange={(e) => setRow(i, { unit: e.target.value })}>
                      {estimateConfig.units.map((u) => (
                        <option key={u}>{u}</option>
                      ))}
                    </Select>
                    <Input aria-label="Markup percent" className="text-right" inputMode="decimal" value={r.markup} onChange={(e) => setRow(i, { markup: e.target.value })} />
                    <p className="tabular col-span-2 text-right font-semibold lg:col-span-1">{formatMoney(p.totalCents)}</p>
                    <div className="col-span-2 lg:col-span-1">{tools}</div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1 border-t border-border/70 bg-surface-2/40 px-3 py-2">
              <Button variant="ghost" size="sm" onClick={() => set("rows", [...f.rows, item()])}>
                <Plus /> Add item
              </Button>
              <Button variant="ghost" size="sm" onClick={() => set("rows", [...f.rows, fee()])}>
                <Plus /> Add % fee
              </Button>
              <Button variant="ghost" size="sm" onClick={() => set("rows", [...f.rows, group(), item()])}>
                <Plus /> Add group
              </Button>
              {others.length > 0 && (
                <Select
                  aria-label="Add from estimate"
                  className="h-9 w-auto border-0 bg-transparent text-sm font-semibold shadow-none"
                  value=""
                  onChange={(e) => {
                    const o = others.find((x) => x.id === e.target.value);
                    if (o) set("rows", [...f.rows, ...o.rows.map((r) => ({ ...r }))]);
                  }}
                >
                  <option value="">+ Add from estimate</option>
                  {others.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              )}
            </div>
            <dl className="tabular flex justify-end gap-8 border-t border-border/70 bg-surface-2/40 px-5 py-4 text-right">
              <div>
                <dt className="text-sm text-muted">Cost</dt>
                <dd className="mt-0.5 font-semibold">{formatMoney(totals.costCents)}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Profit margin</dt>
                <dd className="mt-0.5 font-semibold">{totals.marginPercent === null ? "--" : `${totals.marginPercent}%`}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Estimate total</dt>
                <dd className="mt-0.5 text-lg font-bold">{formatMoney(totals.totalCents)}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <CardHeader title="Payment schedule" />
            <div className="space-y-4 p-5">
              <Check
                label="Add payment schedule"
                checked={f.paymentEnabled}
                onChange={(v) => setF((p) => ({ ...p, paymentEnabled: v, payments: v && !p.payments.length ? estimateConfig.defaultPaymentSchedule.map((s) => ({ description: s.description, percent: String(s.percent) })) : p.payments }))}
              />
              {f.paymentEnabled && (
                <div className="space-y-2">
                  {paymentAmounts(
                    f.payments.map((p) => ({ description: p.description, percent: Number(p.percent) || 0 })),
                    totals.totalCents,
                  ).map((p, i) => (
                    <div key={i} className="grid grid-cols-[minmax(0,1fr)_80px_110px_36px] items-center gap-2">
                      <Input aria-label="Payment" value={f.payments[i].description} placeholder="e.g. Deposit on signing" onChange={(e) => set("payments", f.payments.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                      <Input aria-label="Payment percent" className="text-right" inputMode="decimal" value={f.payments[i].percent} placeholder="%" onChange={(e) => set("payments", f.payments.map((x, j) => (j === i ? { ...x, percent: e.target.value } : x)))} />
                      <p className="tabular text-right text-sm font-semibold">{formatMoney(p.amountCents)}</p>
                      <Button variant="ghost" size="icon" aria-label="Remove payment" onClick={() => set("payments", f.payments.filter((_, j) => j !== i))}>
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Button variant="ghost" size="sm" onClick={() => set("payments", [...f.payments, { description: "", percent: "" }])}>
                      <Plus /> Add payment
                    </Button>
                    <p className={cn("text-sm font-semibold", paymentPct === 100 ? "text-success" : "text-danger")}>
                      {paymentPct}% of 100%
                    </p>
                  </div>
                  <p className="text-xs text-muted">When the client accepts, these payments become the job&apos;s schedule of values (if it doesn&apos;t have one yet).</p>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Add ons" />
            <div className="space-y-4 p-5">
              <Check label="Project summary" checked={f.summaryEnabled} onChange={(v) => set("summaryEnabled", v)} />
              {f.summaryEnabled && (
                <Textarea rows={4} value={f.summary} onChange={(e) => set("summary", e.target.value)} placeholder="What the project is, what's included and what's not, in plain words." />
              )}
              <Check
                label="Terms and conditions"
                checked={f.termsEnabled}
                onChange={(v) => setF((p) => ({ ...p, termsEnabled: v, terms: v && !p.terms ? estimateConfig.defaultTerms : p.terms }))}
              />
              {f.termsEnabled && <Textarea rows={7} value={f.terms} onChange={(e) => set("terms", e.target.value)} />}
              <Check label="Additional files" checked={filesOn} onChange={setFilesOn} />
              {filesOn && (
                <div className="space-y-2 pl-8">
                  {files.map((file) => (
                    <div key={file.path} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                      <a href={`/api/estimates/${estId}/files/${files.indexOf(file)}`} target="_blank" className="flex min-w-0 items-center gap-2 hover:underline">
                        <FileText className="size-4 shrink-0" /> <span className="truncate">{file.name}</span>
                      </a>
                      <button
                        type="button"
                        className="text-xs font-semibold text-danger hover:underline"
                        onClick={() => start(async () => { await removeEstimateFileAction(estId!, file.path); router.refresh(); })}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <input ref={fileInput} type="file" accept="application/pdf,image/png,image/jpeg" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
                  {estId ? (
                    <Button variant="outline" size="sm" disabled={pending} onClick={() => fileInput.current?.click()}>
                      <Paperclip /> Attach plans, photos or PDFs
                    </Button>
                  ) : (
                    <p className="text-sm text-muted">Save the draft first, then attach files (PDF, PNG or JPG, up to 4 MB each).</p>
                  )}
                </div>
              )}
              <Check label="Cover page" checked={f.coverPage} onChange={(v) => set("coverPage", v)} hint="A title page with your logo, the project and the client." />
              <Check label="E-signature" checked={f.requireSignature} onChange={(v) => set("requireSignature", v)} hint="The client signs by typing their name when they accept." />
              <Check
                label="Expires on"
                checked={f.expiresEnabled}
                onChange={(v) => setF((p) => ({ ...p, expiresEnabled: v, expiresOn: v && !p.expiresOn ? addDays(todayISO(), estimateConfig.expiresAfterDays) : p.expiresOn }))}
              />
              {f.expiresEnabled && (
                <div className="pl-8">
                  <Input type="date" className="w-auto" value={f.expiresOn} onChange={(e) => set("expiresOn", e.target.value)} />
                </div>
              )}
            </div>
          </Card>

          <Link href={`/jobs/${jobId}/estimates`} className="inline-block text-sm text-muted hover:text-text">
            Cancel
          </Link>
        </>
      )}
    </div>
  );
}

function Check({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-[15px]">
      <input type="checkbox" className="mt-1 size-[18px] accent-[var(--color-accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

function FormatToggle({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cn("flex w-fit items-center gap-3 text-[15px] font-medium", disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer")}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-accent" : "bg-border")}
      >
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
      </button>
      {label}
    </label>
  );
}
