"use client";

import { Mail } from "lucide-react";
import { buttonVariants } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";

/**
 * "Send it yourself": marks the document as sent (so the client's link works), then opens a ready-to-send email
 * in Gmail or Outlook in the browser, or the computer's email app. (A plain mailto: link does nothing
 * for people who use Gmail in a browser.)
 */
export function ComposeLinks({
  to,
  subject,
  body,
  onSend,
}: {
  to: string;
  subject: string;
  body: string;
  /** Runs first (e.g. mark as sent). Return false to stop. */
  onSend?: () => Promise<boolean>;
}) {
  const e = encodeURIComponent;
  const links = {
    gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${e(to)}&su=${e(subject)}&body=${e(body)}`,
    outlook: `https://outlook.office.com/mail/deeplink/compose?to=${e(to)}&subject=${e(subject)}&body=${e(body)}`,
    app: `mailto:${e(to)}?subject=${e(subject)}&body=${e(body)}`,
  };
  const open = async (kind: keyof typeof links) => {
    // Open the tab right away (browsers block pop-ups opened after waiting), then fill it in
    const tab = kind === "app" ? null : window.open("about:blank", "_blank");
    const ok = onSend ? await onSend() : true;
    if (!ok) {
      tab?.close();
      return;
    }
    if (tab) tab.location.href = links[kind];
    else window.location.href = links[kind];
  };
  const btn = buttonVariants({ variant: "outline", size: "sm" });
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonVariants({ size: "sm" })} onClick={() => open("gmail")}>
          <Mail /> Send with Gmail
        </button>
        <button type="button" className={btn} onClick={() => open("outlook")}>
          <Mail /> Send with Outlook
        </button>
        <button type="button" className={btn} onClick={() => open("app")}>
          Email app on this computer
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        Or paste it yourself: <CopyButton text={body} label="Copy message" />
      </div>
    </div>
  );
}

/** Centered pop-up so the send step can't be missed. */
export function Popup({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onMouseDown={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-surface p-6 text-left shadow-card sm:rounded-2xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <p className="text-lg font-bold">{title}</p>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg px-2 text-2xl leading-none text-muted hover:bg-surface-2">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
