import Link from "next/link";
import { Mail } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { Badge, Card } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";
import type { InboundMessage } from "@/lib/data/repo";

/** The company's invoice email address, how to use it, and recent emails received. */
export function EmailInCard({ address, messages }: { address: string | null; messages: InboundMessage[] }) {
  if (!address) {
    return (
      <Card className="p-4">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Mail className="size-4" /> Email invoices in
        </p>
        <p className="mt-2 text-sm text-muted">
          Not switched on yet. Once it is, your company gets its own address that suppliers (or your AP mailbox) can
          send invoices to. See{" "}
          <Link href="/settings/connections" className="underline">
            Settings → Connections
          </Link>
          .
        </p>
      </Card>
    );
  }

  const latestWithoutInvoice = messages.find((m) => m.invoicesCreated === 0);
  return (
    <Card className="p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Mail className="size-4" /> Your invoice email address
      </p>
      <p className="mt-2 break-all rounded-lg bg-surface-2 px-3 py-2 font-mono text-sm">{address}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <CopyButton text={address} label="Copy address" />
        <Link href="/settings/email" className="text-sm font-medium underline">
          Guided setup →
        </Link>
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-medium">How to send invoices here</summary>
        <div className="mt-2 space-y-3 text-muted">
          <p>
            <strong className="text-text">Easiest: auto-forward from your AP mailbox.</strong> Keep your current
            address (for example ap@yourcompany.com) and add a rule that forwards emails with attachments to the address
            above. Suppliers don&apos;t need to change anything.
          </p>
          <p>
            <strong className="text-text">Gmail / Google Workspace:</strong> Settings → See all settings → Forwarding →
            Add a forwarding address → paste the address. Google sends a confirmation code, which appears below within a
            minute. Then create a filter: <em>Has attachment</em> → <em>Forward to</em> this address.
          </p>
          <p>
            <strong className="text-text">Outlook / Microsoft 365:</strong> Settings → Mail → Rules → Add new rule →
            condition <em>Has attachment</em> → action <em>Forward to</em> this address. If forwards never arrive, your
            Microsoft 365 admin may need to allow automatic forwarding to outside addresses.
          </p>
          <p>
            <strong className="text-text">Or</strong> ask suppliers to email invoices straight to this address, or
            forward one yourself any time.
          </p>
          <p>PDFs and photos become invoices to review. Statements with several invoices are split automatically.</p>
        </div>
      </details>

      {latestWithoutInvoice && (
        <div className="mt-3 rounded-lg border border-accent/40 bg-accent/10 p-3 text-sm">
          <p className="font-medium">Latest email without an invoice</p>
          <p className="mt-1 text-xs text-muted">
            {latestWithoutInvoice.from} · {formatDate(latestWithoutInvoice.receivedAt.slice(0, 10))}
          </p>
          <p className="mt-1 font-medium">{latestWithoutInvoice.subject ?? "(no subject)"}</p>
          {latestWithoutInvoice.snippet && (
            <p className="mt-1 break-words text-xs text-muted">{latestWithoutInvoice.snippet}</p>
          )}
          <p className="mt-2 text-xs text-muted">
            Setting up forwarding? The confirmation code or link is in the text above.
          </p>
        </div>
      )}

      {messages.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium">Recent emails ({messages.length})</summary>
          <ul className="mt-2 divide-y divide-border">
            {messages.map((m) => (
              <li key={m.id} className="flex items-start justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="block truncate">{m.subject ?? "(no subject)"}</span>
                  <span className="block truncate text-xs text-muted">
                    {m.from} · {formatDate(m.receivedAt.slice(0, 10))}
                  </span>
                </span>
                {m.invoicesCreated > 0 ? (
                  <Badge tone="success">{m.invoicesCreated} invoice{m.invoicesCreated > 1 ? "s" : ""}</Badge>
                ) : (
                  <Badge>No invoice</Badge>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
