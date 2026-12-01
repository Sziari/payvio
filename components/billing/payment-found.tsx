"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Landmark } from "lucide-react";
import { Button } from "@/components/ui";
import { recordPayment } from "@/app/(app)/billing/actions";
import { centsToInput, formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/dates";

/** A bank deposit that looks like this invoice's payment: one click marks it paid. */
export function PaymentFound(p: { invoiceId: string; txnId: string; date: string; name: string; amountCents: number; label?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm">
      <p className="flex items-start gap-2">
        <Landmark className="mt-0.5 size-4 shrink-0 text-success" />
        <span>
          <strong>{p.label ?? "Payment found in your bank"}:</strong> {formatMoney(p.amountCents)} deposited {formatDate(p.date)} (&quot;{p.name}&quot;).
        </span>
      </p>
      <Button
        size="sm"
        variant="success"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await recordPayment(p.invoiceId, p.date, centsToInput(p.amountCents), p.txnId);
            if (!r.ok) setError(r.error);
            router.refresh();
          })
        }
      >
        {pending ? "Saving..." : "Mark paid"}
      </Button>
      {error && <p className="w-full text-danger">{error}</p>}
    </div>
  );
}
