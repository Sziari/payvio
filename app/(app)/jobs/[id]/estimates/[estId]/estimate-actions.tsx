"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Ban, CheckCircle2, Copy, Mail, Pencil, Send, Trash2, XCircle } from "lucide-react";
import { Button, Card, Field, Input, Notice, Textarea, buttonVariants } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";
import { ComposeLinks, Popup } from "@/components/billing/compose-links";
import type { EstimateStatus } from "@/lib/estimates";
import {
  deleteEstimateDraft,
  markEstimateAccepted,
  markEstimateDeclined,
  markEstimateSent,
  sendEstimate,
  voidEstimate,
  duplicateEstimate,
  type Result,
} from "../actions";

type Panel = "send" | "approve" | "decline" | null;

export function EstimateActions(p: {
  id: string;
  jobId: string;
  status: EstimateStatus;
  label: string;
  clientEmail: string;
  companyName: string;
  publicLink: string;
  emailReady: boolean;
  canManage: boolean;
  openSend: boolean;
}) {
  const router = useRouter();
  const [panel, setPanel] = useState<Panel>(p.openSend && p.status === "draft" ? "send" : null);
  const [to, setTo] = useState(p.clientEmail);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Result>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      setResult(r);
      if (r.ok) {
        setPanel(null);
        after?.();
        router.refresh();
      }
    });
  const editable = p.status === "draft" || p.status === "declined";
  const emailBody = encodeURIComponent(`Hi,\n\nPlease review estimate ${p.label} from ${p.companyName}:\n${p.publicLink}\n\nThank you!`);

  return (
    <div className="w-full sm:w-auto">
      <div className="flex flex-wrap gap-2 sm:justify-end">
        {editable && (
          <Link href={`/jobs/${p.jobId}/estimates/${p.id}/edit`} className={buttonVariants({ variant: "outline" })}>
            <Pencil /> Edit
          </Link>
        )}
        {p.status === "draft" && (
          <Button variant="ghost" disabled={pending} onClick={() => run(() => deleteEstimateDraft(p.id), () => router.push(`/jobs/${p.jobId}/estimates`))}>
            <Trash2 /> Delete
          </Button>
        )}
        {p.canManage && p.status === "sent" && (
          <>
            <Button variant="ghost" disabled={pending} onClick={() => run(() => voidEstimate(p.id))}>
              <Ban /> Void
            </Button>
            <Button variant="outline" onClick={() => setPanel(panel === "decline" ? null : "decline")}>
              <XCircle /> Declined
            </Button>
          </>
        )}
        {p.canManage && (p.status === "draft" || p.status === "sent") && (
          <Button variant="outline" onClick={() => setPanel(panel === "approve" ? null : "approve")}>
            <CheckCircle2 /> Mark accepted
          </Button>
        )}
        {p.canManage && (p.status === "draft" || p.status === "declined") && (
          <Button variant="accent" onClick={() => setPanel(panel === "send" ? null : "send")}>
            <Send /> Send to client
          </Button>
        )}
        {p.status === "sent" && <CopyButton text={p.publicLink} label="Copy client link" />}
        <Button variant="ghost" disabled={pending} onClick={() => start(async () => { const r = await duplicateEstimate(p.id); setResult(r); if (r.ok && r.id) router.push(`/jobs/${p.jobId}/estimates/${r.id}/edit`); })}>
          <Copy /> Duplicate
        </Button>
      </div>

      {result && !panel && (
        <Notice tone={result.ok ? "success" : "danger"} className="mt-3">
          {result.ok ? (result.message ?? "Done.") : result.error}
        </Notice>
      )}

      {panel === "send" && (
        <Popup title={`Send estimate ${p.label}`} onClose={() => setPanel(null)}>
          {p.emailReady ? (
            <div className="mt-3 space-y-3">
              <Field label="To">
                <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="client@email.com" />
              </Field>
              <Field label="Message (optional)">
                <Textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Hi, here's our estimate for the work we discussed." />
              </Field>
              <p className="text-xs text-muted">They get an email with a link to view it and accept online.</p>
              <Button disabled={pending} onClick={() => run(() => sendEstimate(p.id, to, message))}>
                <Mail /> {pending ? "Sending..." : "Send"}
              </Button>
            </div>
          ) : (
            <div className="mt-3 space-y-3 text-sm">
              <p className="text-muted">Send it from your own email. Payvio marks it as sent and opens an email with the link ready. Just press Send. The client accepts it online and you&apos;ll see it here.</p>
              <Field label="Client's email">
                <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="client@email.com" />
              </Field>
              <ComposeLinks
                to={to}
                subject={`Estimate ${p.label} from ${p.companyName}`}
                body={decodeURIComponent(emailBody)}
                onSend={async () => {
                  if (p.status !== "draft") return true;
                  const r = await markEstimateSent(p.id, to);
                  setResult(r);
                  if (r.ok) {
                    setPanel(null);
                    router.refresh();
                  }
                  return r.ok;
                }}
              />
              {p.status === "draft" && (
                <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => markEstimateSent(p.id, to))}>
                  Already sent it another way? Just mark it as sent
                </Button>
              )}
            </div>
          )}
          {result && !result.ok && <Notice tone="danger" className="mt-3">{result.error}</Notice>}
        </Popup>
      )}

      {panel === "approve" && (
        <Card className="mt-4 space-y-3 p-5 text-left sm:w-[440px]">
          <p className="font-semibold">The client accepted estimate {p.label}</p>
          <p className="text-sm text-muted">Use this if they accepted on paper, by email or in person. If the job has no schedule of values yet, this estimate becomes it.</p>
          <Field label="Accepted by">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Client's name" />
          </Field>
          <Button disabled={pending || !name.trim()} onClick={() => run(() => markEstimateAccepted(p.id, name))}>
            <CheckCircle2 /> Mark accepted
          </Button>
          {result && !result.ok && <Notice tone="danger">{result.error}</Notice>}
        </Card>
      )}

      {panel === "decline" && (
        <Card className="mt-4 space-y-3 p-5 text-left sm:w-[440px]">
          <p className="font-semibold">The client declined estimate {p.label}</p>
          <Field label="Reason (optional)">
            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <Button variant="danger" disabled={pending} onClick={() => run(() => markEstimateDeclined(p.id, reason))}>
            Mark declined
          </Button>
        </Card>
      )}
    </div>
  );
}
