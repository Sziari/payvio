"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2 } from "lucide-react";
import { Card } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";

type Status = {
  received: number;
  invoices: number;
  latest: { subject: string | null; from: string | null; at: string } | null;
  confirmation: { code: string | null; link: string | null } | null;
};

/** Checks every few seconds for the Gmail confirmation code and the first forwarded email. */
export function LiveStatus({ provider }: { provider: "google" | "microsoft" | "other" }) {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    let stop = false;
    const started = Date.now();
    const tick = async () => {
      try {
        const res = await fetch("/api/email-setup/status", { cache: "no-store" });
        if (res.ok) setStatus(await res.json());
      } catch {}
      // Keep checking for 15 minutes while the page is open
      if (!stop && Date.now() - started < 15 * 60_000) setTimeout(tick, 5000);
    };
    tick();
    return () => {
      stop = true;
    };
  }, []);

  const working = (status?.invoices ?? 0) > 0;
  const code = status?.confirmation?.code;
  const link = status?.confirmation?.link;

  return (
    <div className="space-y-4">
      {provider !== "microsoft" && (code || link) && (
        <Card className="border-accent/50 bg-accent/10 p-4">
          <p className="font-semibold">Your Gmail confirmation code</p>
          {code && (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span className="font-mono text-3xl font-semibold tracking-widest">{code}</span>
              <CopyButton text={code} label="Copy code" />
            </div>
          )}
          <p className="mt-2 text-sm text-muted">
            Paste it into Gmail where it asks for the confirmation code{link ? ", or" : "."}
          </p>
          {link && (
            <a href={link} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-medium underline">
              open Google&apos;s confirmation link <ExternalLink className="size-3.5" />
            </a>
          )}
        </Card>
      )}

      <Card className="flex items-start gap-3 p-4">
        {working ? (
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success" />
        ) : (
          <Loader2 className="mt-0.5 size-6 shrink-0 animate-spin text-muted" />
        )}
        <div className="min-w-0">
          {working ? (
            <>
              <p className="font-semibold text-success">It&apos;s working!</p>
              <p className="text-sm text-muted">
                {status!.invoices} invoice{status!.invoices > 1 ? "s" : ""} received by email. New ones will appear in
                your AP Inbox on their own.
              </p>
            </>
          ) : status?.received ? (
            <>
              <p className="font-semibold">Email received, but no invoice in it yet</p>
              <p className="truncate text-sm text-muted">
                Last: &quot;{status.latest?.subject ?? "(no subject)"}&quot;. Forward an email with a PDF invoice attached to test.
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold">Waiting for your first email…</p>
              <p className="text-sm text-muted">
                When the rule is set up, forward one supplier invoice to your AP mailbox. This box turns green when it arrives.
              </p>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
