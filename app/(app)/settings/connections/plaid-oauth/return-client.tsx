"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { usePlaidLink } from "react-plaid-link";
import { Loader2 } from "lucide-react";
import { Card, Notice, buttonVariants } from "@/components/ui";
import { PLAID_PENDING_KEY, finishPlaid, type PlaidPending } from "../connect-buttons";
import type { Result } from "../actions";

function readPending(): PlaidPending | null {
  try {
    const raw = sessionStorage.getItem(PLAID_PENDING_KEY);
    const p = raw ? (JSON.parse(raw) as PlaidPending) : null;
    return p && typeof p.token === "string" ? p : null;
  } catch {
    return null;
  }
}

function clearPending() {
  try {
    sessionStorage.removeItem(PLAID_PENDING_KEY);
  } catch {
    // ignore
  }
}

export function PlaidOAuthReturn() {
  const router = useRouter();
  const [pending, setPending] = useState<PlaidPending | null>(null);
  const [checked, setChecked] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, start] = useTransition();

  useEffect(() => {
    setPending(readPending());
    setChecked(true);
  }, []);

  const { open, ready } = usePlaidLink({
    token: pending?.token ?? null,
    receivedRedirectUri: typeof window !== "undefined" ? window.location.href : undefined,
    onSuccess: (publicToken, metadata) =>
      start(async () => {
        clearPending();
        const r = await finishPlaid(publicToken, metadata.institution?.name ?? null, pending?.reconnectId);
        setResult(r);
        if (r.ok) router.replace("/settings/connections");
      }),
    onExit: () => {
      clearPending();
      router.replace("/settings/connections");
    },
  });

  useEffect(() => {
    if (pending && ready) open();
  }, [pending, ready, open]);

  if (checked && !pending && !result) {
    return (
      <Card className="p-5 text-sm">
        <p>This page only works right after signing in at your bank. Please start again from Connections.</p>
        <Link href="/settings/connections" className={`${buttonVariants({ size: "sm" })} mt-3`}>
          Back to Connections
        </Link>
      </Card>
    );
  }

  return (
    <Card className="p-5 text-sm">
      {result && !result.ok ? (
        <>
          <Notice tone="danger">{result.error}</Notice>
          <Link href="/settings/connections" className={`${buttonVariants({ size: "sm" })} mt-3`}>
            Back to Connections
          </Link>
        </>
      ) : (
        <p className="flex items-center gap-2">
          <Loader2 className="size-4 animate-spin" />
          {busy ? "Saving your bank accounts..." : "Reconnecting to your bank..."}
        </p>
      )}
    </Card>
  );
}
