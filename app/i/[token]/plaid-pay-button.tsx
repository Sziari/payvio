"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { usePlaidLink, type PlaidLinkOnSuccessMetadata } from "react-plaid-link";
import { Landmark, Loader2 } from "lucide-react";
import { Notice } from "@/components/ui";
import { finishPlaidPayment, startPlaidPayment } from "./plaid-actions";

/** The GC signs in to their own bank on Plaid's screen, then the ACH payment starts. */
export function PlaidPayButton({ token, companyName, amountLabel, testMode }: { token: string; companyName: string; amountLabel: string; testMode: boolean }) {
  const router = useRouter();
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const onSuccess = useCallback(
    (publicToken: string | null, metadata: PlaidLinkOnSuccessMetadata) => {
      setLinkToken(null);
      if (!publicToken) {
        setError("The bank sign-in didn't finish. Please try again.");
        return;
      }
      start(async () => {
        const r = await finishPlaidPayment(token, publicToken, metadata.accounts?.[0]?.id ?? null);
        if (!r.ok) setError(r.error);
        else router.refresh();
      });
    },
    [token, router],
  );
  const { open, ready } = usePlaidLink({ token: linkToken, onSuccess, onExit: () => setLinkToken(null) });
  useEffect(() => {
    if (linkToken && ready) open();
  }, [linkToken, ready, open]);

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={busy || !!linkToken}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await startPlaidPayment(token);
            if (r.ok) setLinkToken(r.linkToken);
            else setError(r.error);
          })
        }
        className="flex w-full items-start gap-3 rounded-xl border-2 border-success/50 bg-success/5 p-4 text-left hover:bg-success/10 disabled:opacity-60"
      >
        {busy || linkToken ? <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-success" /> : <Landmark className="mt-0.5 size-5 shrink-0 text-success" />}
        <span>
          <span className="block font-semibold">Pay by bank with Plaid{testMode ? " (test mode)" : ""}</span>
          <span className="text-sm text-muted">Sign in to your bank on Plaid&apos;s secure screen. We never see your bank login or account number.</span>
        </span>
      </button>
      <p className="text-xs text-muted">
        By continuing, you authorize a one-time ACH debit of {amountLabel} from the bank account you choose, paid to {companyName}.
      </p>
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
