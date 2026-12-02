"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus } from "lucide-react";
import { Button, Card, Field, Input, Notice, Textarea } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { BusinessFields } from "./fields";
import { removeCompanyLogo, saveBusiness, uploadCompanyLogo, type Result } from "../actions";

const Optional = () => <span className="ml-1.5 font-normal text-muted">Optional</span>;

export function BusinessForm({
  initial,
  logoUrl,
  canEdit,
}: {
  initial: BusinessFields;
  logoUrl: string | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, start] = useTransition();
  const [logoPending, startLogo] = useTransition();
  const logoInput = useRef<HTMLInputElement>(null);
  const dirty = useMemo(() => JSON.stringify(f) !== JSON.stringify(saved), [f, saved]);
  const set = <K extends keyof BusinessFields>(k: K, v: BusinessFields[K]) => setF((p) => ({ ...p, [k]: v }));

  const save = () =>
    start(async () => {
      const r = await saveBusiness(f);
      setResult(r);
      if (r.ok) {
        setSaved(f);
        router.refresh();
      }
    });

  const uploadLogo = (file: File) =>
    startLogo(async () => {
      const fd = new FormData();
      fd.append("logo", file);
      const r = await uploadCompanyLogo(fd);
      setResult(r);
      router.refresh();
    });

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[1.75rem] font-bold tracking-tight">Business</h2>
          <p className="mt-1 text-[15px] text-muted">Used on your invoices, emails and the page clients see.</p>
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            <Button variant="ghost" disabled={!dirty || pending} onClick={() => { setF(saved); setResult(null); }}>
              Discard changes
            </Button>
            <Button variant="accent" disabled={!dirty || pending} onClick={save}>
              {pending ? "Saving..." : "Save"}
            </Button>
          </div>
        )}
      </div>
      {result && (
        <Notice tone={result.ok ? "success" : "danger"} className="mb-4">
          {result.ok ? (result.message ?? "Saved.") : result.error}
        </Notice>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="min-w-0 p-6">
          <fieldset disabled={!canEdit} className="min-w-0 space-y-5">
            <h3 className="font-semibold">Business information</h3>
            <Field label="Business name">
              <Input value={f.name} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field label="Business email">
              <Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} placeholder="office@yourcompany.com" />
            </Field>
            <Toggle checked={f.showEmailOnDocuments} onChange={(v) => set("showEmailOnDocuments", v)} label="Show business email on invoices" />

            <div>
              <p className="mb-1.5 text-sm font-medium">
                Business address <Optional />
              </p>
              <div className="overflow-hidden rounded-xl border border-border shadow-sm">
                <input className="h-11 w-full border-b border-border bg-surface px-3.5 text-sm outline-none" placeholder="Street address" value={f.address} onChange={(e) => set("address", e.target.value)} />
                <input className="h-11 w-full border-b border-border bg-surface px-3.5 text-sm outline-none" placeholder="Apt / Suite / Unit #" value={f.address2} onChange={(e) => set("address2", e.target.value)} />
                <div className="grid grid-cols-[minmax(0,1fr)_72px_96px]">
                  <input className="h-11 min-w-0 border-r border-border bg-surface px-3.5 text-sm outline-none" placeholder="City" value={f.city} onChange={(e) => set("city", e.target.value)} />
                  <input className="h-11 min-w-0 border-r border-border bg-surface px-3 text-sm uppercase outline-none" placeholder="State" maxLength={2} value={f.state} onChange={(e) => set("state", e.target.value.toUpperCase())} />
                  <input className="h-11 min-w-0 bg-surface px-3 text-sm outline-none" placeholder="ZIP" inputMode="numeric" value={f.zip} onChange={(e) => set("zip", e.target.value)} />
                </div>
              </div>
            </div>

            <Field label={(<>Phone <Optional /></>)}>
              <Input type="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} placeholder="(555) 123-4567" />
            </Field>
            <Field label={(<>License number <Optional /></>)} hint="California contractors must show their CSLB license number on contracts and invoices.">
              <Input value={f.licenseNumber} onChange={(e) => set("licenseNumber", e.target.value)} placeholder="CSLB #1234567" />
            </Field>

            <div>
              <p className="mb-1.5 text-sm font-medium">
                Business logo <Optional />
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <div className="grid h-16 w-28 place-items-center overflow-hidden rounded-lg border border-border bg-white p-1.5">
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoUrl} alt="Logo" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <span className="text-xs text-muted">No logo</span>
                  )}
                </div>
                <input
                  ref={logoInput}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])}
                />
                <Button type="button" variant="outline" size="sm" disabled={logoPending} onClick={() => logoInput.current?.click()}>
                  <ImagePlus /> {logoPending ? "Uploading..." : logoUrl ? "Replace" : "Upload logo"}
                </Button>
                {logoUrl && (
                  <button
                    type="button"
                    className="text-sm font-semibold text-danger hover:underline"
                    onClick={() => startLogo(async () => { setResult(await removeCompanyLogo()); router.refresh(); })}
                  >
                    Remove
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-xs text-muted">PNG or JPG, up to 2 MB. Saved right away.</p>
            </div>

            <div className="border-t border-border pt-5">
              <h3 className="font-semibold">Invoice settings</h3>
              <p className="mt-0.5 text-sm text-muted">Filled in on every new invoice. You can still change them per invoice.</p>
            </div>
            <Field label={(<>Default invoice memo <Optional /></>)}>
              <Textarea rows={3} value={f.defaultInvoiceMemo} onChange={(e) => set("defaultInvoiceMemo", e.target.value)} placeholder="Thank you for your business." />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={(<>Payment terms (days) <Optional /></>)} hint="Due date = invoice date + this. Net 30 = 30.">
                <Input inputMode="numeric" value={f.defaultPaymentTermsDays} onChange={(e) => set("defaultPaymentTermsDays", e.target.value.replace(/\D/g, ""))} placeholder="30" />
              </Field>
              <Field label={(<>Retention % <Optional /></>)} hint="Held back by GCs until the job is done.">
                <Input inputMode="decimal" value={f.defaultRetentionPercent} onChange={(e) => set("defaultRetentionPercent", e.target.value)} placeholder="10" />
              </Field>
            </div>

            <div className="border-t border-border pt-5">
              <h3 className="font-semibold">Getting paid</h3>
              <p className="mt-0.5 text-sm text-muted">
                Shown on every invoice, for clients who pay from their own bank or AP system. Clients who make you submit through their system (Procore,
                Textura...) are set up in Settings → Clients.
              </p>
            </div>
            <Field
              label={(<>Payment instructions <Optional /></>)}
              hint="For example: ACH to Bank of America, routing 121000358, account ending 4321. Or: Make checks payable to Advance Concrete, mail to..."
            >
              <Textarea rows={3} value={f.paymentInstructions} onChange={(e) => set("paymentInstructions", e.target.value)} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px]">
              <Field label={(<>Your own payment link <Optional /></>)} hint="If you already take payments somewhere (QuickBooks Payments, your bank). Adds a Pay online button.">
                <Input value={f.paymentPortalUrl} onChange={(e) => set("paymentPortalUrl", e.target.value)} placeholder="https://" />
              </Field>
              <Field label={(<>Button text <Optional /></>)}>
                <Input value={f.paymentPortalLabel} onChange={(e) => set("paymentPortalLabel", e.target.value)} placeholder="Pay online" />
              </Field>
            </div>
          </fieldset>
        </Card>

        <div className="xl:sticky xl:top-8 xl:self-start">
          <p className="mb-2 text-sm font-semibold text-muted">Invoice preview</p>
          <InvoicePreview f={f} logoUrl={logoUrl} />
          <p className="mt-2 text-xs italic text-muted">This preview uses example numbers. Your real invoices use your jobs and amounts.</p>
        </div>
      </div>
    </>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 text-sm">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn("relative h-6 w-11 rounded-full transition-colors", checked ? "bg-accent" : "bg-border")}
      >
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
      </button>
      {label}
    </label>
  );
}

/** Live preview of how business details look on an invoice (example numbers). */
function InvoicePreview({ f, logoUrl }: { f: BusinessFields; logoUrl: string | null }) {
  const cityLine = [f.city, [f.state, f.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const today = new Date();
  const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
  const due = new Date(today.getTime() + (Number(f.defaultPaymentTermsDays) || 30) * 86_400_000);
  const retention = Math.min(Math.max(Number(f.defaultRetentionPercent) || 0, 0), 50);
  const subtotal = 5500;
  const retained = (subtotal * retention) / 100;
  const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

  return (
    <Card className="p-7 text-[13px] leading-relaxed">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xl font-bold">Invoice #2</p>
          <p className="font-semibold">{f.name || "Your business name"}</p>
          {(f.address || f.address2) && <p>{[f.address, f.address2].filter(Boolean).join(", ")}</p>}
          {cityLine && <p>{cityLine}</p>}
          {f.phone && <p>{f.phone}</p>}
          {f.email && f.showEmailOnDocuments && <p>{f.email}</p>}
          {f.licenseNumber && <p className="text-muted">License {f.licenseNumber}</p>}
        </div>
        {logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="" className="max-h-20 max-w-[160px] shrink-0 object-contain" />
        )}
      </div>
      <div className="my-5 border-t-2 border-text" />
      <div className="grid grid-cols-2 gap-4">
        <div><p className="font-semibold">Invoice to</p><p className="mt-1 font-bold">Summit GC</p><p>455 Nut Tree Rd</p></div>
        <div><p className="font-semibold">Job</p><p className="mt-1 font-bold">Medical Office</p><p>Vacaville, CA</p></div>
        <div><p className="font-semibold">Due date</p><p className="mt-1 font-bold">{fmt(due)}</p></div>
        <div><p className="font-semibold">Issued</p><p className="mt-1 font-bold">{fmt(today)}</p></div>
      </div>
      <div className="my-5 border-t-2 border-text" />
      <div className="flex justify-between border-b border-border pb-1 text-xs"><span>Description</span><span>Amount</span></div>
      <div className="flex justify-between border-b border-border py-2"><span>Footings and foundation</span><span>$3,500.00</span></div>
      <div className="flex justify-between border-b border-border py-2"><span>Slab on grade</span><span>$2,000.00</span></div>
      <div className="mt-4 space-y-4">
        <div>
          {f.defaultInvoiceMemo && (
            <>
              <p className="font-semibold">Memo</p>
              <p className="whitespace-pre-line">{f.defaultInvoiceMemo}</p>
            </>
          )}
        </div>
        {f.paymentInstructions && (
          <div>
            <p className="font-semibold">How to pay</p>
            <p className="whitespace-pre-line">{f.paymentInstructions}</p>
          </div>
        )}
        <div className="ml-auto max-w-xs space-y-1">
          <div className="flex justify-between"><span className="font-semibold">Subtotal</span><span>{money(subtotal)}</span></div>
          {retention > 0 && <div className="flex justify-between gap-2"><span>Less retention ({retention}%)</span><span>-{money(retained)}</span></div>}
          <div className="flex justify-between gap-2 whitespace-nowrap border-t-2 border-text pt-1 text-base font-bold"><span>Amount due</span><span>{money(subtotal - retained)}</span></div>
        </div>
      </div>
    </Card>
  );
}
