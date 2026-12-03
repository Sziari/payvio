"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button, Field } from "@/components/ui";
import { runPlaidTestPayment, type TestStep } from "../plaid-payouts-actions";

export function PlaidTestRunner({ invoices }: { invoices: { id: string; label: string }[] }) {
  const [invoiceId, setInvoiceId] = useState(invoices[0]?.id ?? "");
  const [steps, setSteps] = useState<TestStep[] | null>(null);
  const [busy, start] = useTransition();
  return (
    <div className="space-y-4">
      <Field label="Invoice to pay">
        <select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm">
          {invoices.map((i) => (
            <option key={i.id} value={i.id}>
              {i.label}
            </option>
          ))}
        </select>
      </Field>
      <Button disabled={busy || !invoiceId} onClick={() => start(async () => setSteps(await runPlaidTestPayment(invoiceId)))}>
        {busy && <Loader2 className="animate-spin" />} {busy ? "Running (about 20 seconds)..." : "Run test payment"}
      </Button>
      {steps && (
        <ol className="space-y-2 text-sm">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-2">
              {s.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-danger" />}
              <span>{s.text}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
