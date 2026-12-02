"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ChevronDown, Copy, Download, Mail, Pencil, Send, Wallet } from "lucide-react";
import { Button, Card, Field, Input, Notice, Textarea, buttonVariants } from "@/components/ui";
import { ComposeLinks, Popup } from "@/components/billing/compose-links";
import { centsToInput } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import type { CustomerInvoiceStatus } from "@/lib/customer-invoices";
import {
  deleteDraft,
  duplicateInvoice,
  markSentManually,
  markUnpaid,
  recordPayment,
  sendCustomerInvoice,
  voidInvoice,
  type Result,
} from "@/app/(app)/billing/actions";

type Props = {
  id: string;
  jobId: string;
  status: CustomerInvoiceStatus;
  billToEmail: string | null;
  amountDueCents: number;
  publicLink: string;
  emailReady: boolean;
  canManage: boolean;
  companyName: string;
  numberLabel: string;
  clientPortal?: { name: string; url: string | null; notes: string | null } | null;
};

/** The "More" menu, the main button, and the Send / Record payment panels. */
export function InvoiceActions(p: Props) {
  const router = useRouter();
  const [panel, setPanel] = useState<"send" | "pay" | null>(null);
  const [menu, setMenu] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, start] = useTransition();
  const menuRef = useRef<HTMLDivElement>(null);
  const [to, setTo] = useState(p.billToEmail ?? "");
  const [message, setMessage] = useState("");
  const [paidOn, setPaidOn] = useState(todayISO());
  const [paidAmount, setPaidAmount] = useState(centsToInput(p.amountDueCents));

  useEffect(() => {
    const close = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenu(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const run = (fn: () => Promise<Result>, after?: (r: Result) => void) =>
    start(async () => {
      setMenu(false);
      const r = await fn();
      setResult(r);
      if (r.ok) {
        setPanel(null);
        after?.(r);
        router.refresh();
      }
    });

  const menuItem = "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2";
  const emailBody = encodeURIComponent(
    `Hello,\n\nPlease find ${p.companyName} invoice ${p.numberLabel} here:\n${p.publicLink}\n\nYou can view and download the PDF from that link.\n\nThank you!`,
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative" ref={menuRef}>
          <Button variant="outline" onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
            More <ChevronDown />
          </Button>
          {menu && (
            <div className="absolute right-0 z-30 mt-2 w-56 rounded-xl border border-border bg-surface p-1.5 shadow-lg">
              <a className={menuItem} href={`/api/customer-invoices/${p.id}/pdf?download=1`}>
                <Download className="size-4" /> Download PDF
              </a>
              {p.status !== "draft" && p.status !== "void" && (
                <button className={menuItem} onClick={() => { navigator.clipboard?.writeText(p.publicLink); setMenu(false); setResult({ ok: true, message: "Client link copied." }); }}>
                  <Copy className="size-4" /> Copy client link
                </button>
              )}
              <button className={menuItem} onClick={() => run(() => duplicateInvoice(p.id), (r) => r.ok && r.id && router.push(`/jobs/${p.jobId}/invoices/${r.id}`))}>
                <Copy className="size-4" /> Duplicate as new draft
              </button>
              {p.status === "paid" && p.canManage && (
                <button className={menuItem} onClick={() => run(() => markUnpaid(p.id))}>Mark as not paid</button>
              )}
              {(p.status === "sent" || p.status === "draft") && p.canManage && p.status !== "draft" && (
                <button className={`${menuItem} text-danger`} onClick={() => confirm("Void this invoice? It will be removed from your cash forecast.") && run(() => voidInvoice(p.id))}>
                  Void invoice
                </button>
              )}
              {p.status === "draft" && (
                <button
                  className={`${menuItem} text-danger`}
                  onClick={() => confirm("Delete this draft?") && run(() => deleteDraft(p.id), () => router.push(`/jobs/${p.jobId}/invoices`))}
                >
                  Delete draft
                </button>
              )}
            </div>
          )}
        </div>

        {p.status === "draft" && (
          <Link href={`/jobs/${p.jobId}/invoices/${p.id}/edit`} className={buttonVariants({ variant: "outline" })}>
            <Pencil /> Continue editing
          </Link>
        )}
        {(p.status === "draft" || p.status === "sent") && p.canManage && (
          <Button variant={p.status === "draft" ? "accent" : "outline"} onClick={() => setPanel(panel === "send" ? null : "send")}>
            <Send /> {p.status === "draft" ? "Send invoice" : "Send again"}
          </Button>
        )}
        {p.status === "sent" && p.canManage && (
          <Button variant="accent" onClick={() => setPanel(panel === "pay" ? null : "pay")}>
            <Wallet /> Record payment
          </Button>
        )}
      </div>

      {result && !panel && (
        <Notice tone={result.ok ? "success" : "danger"} className="mt-3">
          {result.ok ? (result.message ?? "Done.") : result.error}
        </Notice>
      )}

      {panel === "send" && (
        <Popup title={`Send invoice ${p.numberLabel}`} onClose={() => setPanel(null)}>
          {p.emailReady && !p.clientPortal ? (
            <div className="space-y-3">
              <Field label="To">
                <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="ap@client.com" />
              </Field>
              <Field label="Message (optional)">
                <Textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Hi, attached is our invoice for this month's work." />
              </Field>
              <p className="text-xs text-muted">They get an email with the PDF attached and a link to view it online. Replies come to you.</p>
              <Button disabled={pending} onClick={() => run(() => sendCustomerInvoice(p.id, to, message))}>
                <Mail /> {pending ? "Sending..." : "Send"}
              </Button>
            </div>
          ) : p.clientPortal ? (
            <div className="space-y-4 text-sm">
              <p>
                This client pays through <strong>{p.clientPortal.name}</strong>. Upload the invoice there, then confirm here so Payvio tracks it.
              </p>
              {p.clientPortal.notes && <p className="rounded-lg bg-surface-2 p-3 text-xs">{p.clientPortal.notes}</p>}
              <ol className="list-decimal space-y-2 pl-5">
                <li>
                  <a className="underline" href={`/api/customer-invoices/${p.id}/pdf?download=1`}>
                    Download the invoice PDF
                  </a>
                </li>
                <li>
                  {p.clientPortal.url ? (
                    <a className="underline" href={p.clientPortal.url} target="_blank" rel="noopener noreferrer">
                      Open {p.clientPortal.name}
                    </a>
                  ) : (
                    <>Log in to {p.clientPortal.name}</>
                  )}{" "}
                  and submit it.
                </li>
              </ol>
              <Button disabled={pending} onClick={() => run(() => markSentManually(p.id, p.clientPortal!.name, "client_portal"))}>
                I&apos;ve submitted it
              </Button>
              <p className="text-xs text-muted">When their payment lands in your bank, Payvio spots it and offers Mark paid.</p>
            </div>
          ) : (
            <div className="space-y-4 text-sm">
              <p>
                Send it from your own email. Payvio marks the invoice as sent and opens an email with the invoice link ready. Just press
                Send. You&apos;ll see here when the client opens it.
              </p>
              <Field label="Client's email">
                <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="ap@client.com" />
              </Field>
              <ComposeLinks
                to={to}
                subject={`Invoice ${p.numberLabel} from ${p.companyName}`}
                body={decodeURIComponent(emailBody)}
                onSend={async () => {
                  if (p.status === "sent") return true;
                  const r = await markSentManually(p.id, to);
                  setResult(r);
                  if (r.ok) {
                    setPanel(null);
                    router.refresh();
                  }
                  return r.ok;
                }}
              />
              <p className="text-xs text-muted">
                Want to attach the PDF too?{" "}
                <a className="underline" href={`/api/customer-invoices/${p.id}/pdf?download=1`}>
                  Download it
                </a>{" "}
                and add it to the email. The link in the email already lets them view and download it.
              </p>
              {p.status === "draft" && (
                <div className="border-t border-border pt-3">
                  <p className="text-xs text-muted">Already sent it another way (printed, through the GC&apos;s portal)?</p>
                  <Button variant="ghost" size="sm" className="mt-1" disabled={pending} onClick={() => run(() => markSentManually(p.id, to, "other"))}>
                    Just mark it as sent
                  </Button>
                </div>
              )}
            </div>
          )}
          {result && !result.ok && <Notice tone="danger" className="mt-3">{result.error}</Notice>}
        </Popup>
      )}

      {panel === "pay" && (
        <Card className="mt-4 p-5 text-left">
          <p className="font-semibold">Record payment</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Date received">
              <Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
            </Field>
            <Field label="Amount received ($)">
              <Input inputMode="decimal" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} />
            </Field>
          </div>
          <Button className="mt-3" disabled={pending} onClick={() => run(() => recordPayment(p.id, paidOn, paidAmount))}>
            Save payment
          </Button>
          {result && !result.ok && <Notice tone="danger" className="mt-3">{result.error}</Notice>}
        </Card>
      )}
    </div>
  );
}
