import Link from "next/link";
import { formatDate } from "@/lib/dates";
import { Notice, buttonVariants } from "@/components/ui";
import type { EmailInHealth } from "@/lib/inbound";

/**
 * Loud warning when email-in isn't working, shown at the top of the AP Inbox and the Dashboard.
 * Silent when everything is fine or nothing has been set up yet.
 */
export function EmailInAlert({ health }: { health: EmailInHealth }) {
  if (health.kind === "confirm") {
    return (
      <Notice tone="danger" className="mb-4" title="Email forwarding isn't on yet">
        <p>
          Gmail is waiting for you to confirm forwarding to Payvio. Until you do, invoices sent to your AP mailbox
          won&apos;t reach Payvio.
        </p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Sign in to Gmail as your AP mailbox (for example ap@yourcompany.com) in this browser.</li>
          <li>
            {health.link ? "Click Confirm in Gmail below" : "In Gmail forwarding settings, enter the code below"}, then
            in Gmail choose <strong>Forward a copy of incoming mail</strong> to the Payvio address and click{" "}
            <strong>Save Changes</strong>.
          </li>
        </ol>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {health.link && (
            <a href={health.link} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "sm" })}>
              Confirm in Gmail
            </a>
          )}
          {health.code && (
            <span className="text-sm">
              Code: <span className="font-mono font-semibold">{health.code}</span>
            </span>
          )}
        </div>
      </Notice>
    );
  }

  if (health.kind === "quiet") {
    return (
      <Notice tone="accent" className="mb-4" title={`No emails received in ${health.days} days`}>
        <p>
          The last email reached Payvio on {formatDate(health.lastAt.slice(0, 10))}. If your suppliers have sent
          invoices since then, check that forwarding is still on in your AP mailbox and that it uses the address shown
          in the{" "}
          <Link href="/inbox" className="underline">
            AP Inbox
          </Link>
          . Then forward one invoice to test.
        </p>
      </Notice>
    );
  }

  return null;
}
