"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Building2, CalendarCheck, CreditCard } from "lucide-react";
import { Button, Field, Input, Notice } from "@/components/ui";
import { addDays, formatDate, todayISO } from "@/lib/dates";
import { payInvoiceOnline } from "./pay-actions";
import { planPayment } from "./plan-actions";
import { PlaidPayButton } from "./plaid-pay-button";

/** On the client's invoice page: pay online now, or say they'll pay through their own AP system (and when). */
export function PayChoice({
  token,
  canPayOnline,
  plaid,
  dueDate,
  planned,
}: {
  token: string;
  canPayOnline: boolean;
  plaid?: { companyName: string; amountLabel: string; testMode: boolean } | null;
  dueDate: string | null;
  planned: { date: string; reference: string | null } | null;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"choose" | "ap">(planned ? "choose" : "choose");
  const [date, setDate] = useState(planned?.date ?? (dueDate && dueDate >= todayISO() ? dueDate : addDays(todayISO(), 7)));
  const [ref, setRef] = useState(planned?.reference ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (mode === "ap")
    return (
      <div className="space-y-3">
        <p className="font-semibold">Pay through your AP system</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="When will you pay?">
            <Input type="date" value={date} min={todayISO()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Reference (optional)" hint="PO, check or payment batch number.">
            <Input value={ref} onChange={(e) => setRef(e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await planPayment(token, date, ref);
                if (r.error) setError(r.error);
                else {
                  setMode("choose");
                  router.refresh();
                }
              })
            }
          >
            <CalendarCheck /> {pending ? "Saving..." : "Confirm"}
          </Button>
          <Button variant="ghost" onClick={() => setMode("choose")}>
            Back
          </Button>
        </div>
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    );

  return (
    <div className="space-y-3">
      {planned && (
        <Notice tone="success">
          Thanks! Payment planned for {formatDate(planned.date)} through your AP system{planned.reference ? ` (ref ${planned.reference})` : ""}.
        </Notice>
      )}
      <p className="font-semibold">How would you like to pay?</p>
      <div className={`grid gap-3 ${canPayOnline || plaid ? "sm:grid-cols-2" : ""}`}>
        {plaid && <PlaidPayButton token={token} {...plaid} />}
        {canPayOnline && (
          <form action={payInvoiceOnline.bind(null, token)}>
            <button className="flex w-full items-start gap-3 rounded-xl border-2 border-success/50 bg-success/5 p-4 text-left hover:bg-success/10">
              <CreditCard className="mt-0.5 size-5 shrink-0 text-success" />
              <span>
                <span className="block font-semibold">Pay by bank now</span>
                <span className="text-sm text-muted">Connect your bank by logging in, or enter your routing and account number. ACH transfer, secured by Stripe.</span>
              </span>
            </button>
          </form>
        )}
        <button
          type="button"
          onClick={() => setMode("ap")}
          className="flex w-full items-start gap-3 rounded-xl border-2 border-border p-4 text-left hover:bg-surface-2"
        >
          <Building2 className="mt-0.5 size-5 shrink-0 text-muted" />
          <span>
            <span className="block font-semibold">{planned ? "Change our payment date" : "We'll pay through our AP system"}</span>
            <span className="text-sm text-muted">Tell us when to expect payment (check, ACH or your payment portal).</span>
          </span>
        </button>
      </div>
    </div>
  );
}
