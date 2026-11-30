import Link from "next/link";
import { ArrowLeft, Mail, Send } from "lucide-react";
import { brand } from "@/config/brand";
import { requireContext } from "@/lib/data/context";
import { detectMailProvider } from "@/lib/email-provider";
import { inboundAddress, type MailProvider } from "@/lib/inbound";
import { Badge, Card, CardHeader, Notice, PageHeader, buttonVariants } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";
import { cn } from "@/lib/utils";
import { LiveStatus } from "./live-status";

export const dynamic = "force-dynamic";

const NAMES: Record<MailProvider, string> = { google: "Gmail / Google Workspace", microsoft: "Outlook / Microsoft 365", other: "Other email" };

/** Plain-text steps, shown on the page and used in the "send to my IT person" email. */
function forwardingSteps(provider: MailProvider, address: string): string[] {
  if (provider === "google") {
    return [
      "Sign in to the AP mailbox (for example ap@yourcompany.com) in Gmail on a computer.",
      "Click the gear icon (top right), then See all settings.",
      "Open the Forwarding and POP/IMAP tab and click Add a forwarding address.",
      `Paste this address and click Next, then Proceed: ${address}`,
      `Google sends a confirmation code to ${brand.name}. It appears on this page within a minute. Paste it into Gmail and click Verify.`,
      "Do not turn on 'Forward a copy of incoming mail' for everything. Instead, click 'creating a filter' (or the search box's filter icon).",
      "In the filter, tick Has attachment, then click Create filter.",
      `Tick Forward it to, choose ${address}, and click Create filter.`,
    ];
  }
  if (provider === "microsoft") {
    return [
      "Sign in to the AP mailbox (for example ap@yourcompany.com) at outlook.office.com.",
      "Click the gear icon (top right), then Mail, then Rules, then Add new rule.",
      `Name it "Send invoices to ${brand.name}".`,
      "Condition: Has attachment.",
      `Action: Forward to, and paste: ${address}`,
      "Leave 'Stop processing more rules' unticked, then Save.",
      "If forwarded emails never arrive: your Microsoft 365 admin needs to allow automatic forwarding to outside addresses (Microsoft Defender, Anti-spam, Outbound policy, Automatic forwarding rules: On).",
    ];
  }
  return [
    "Open the settings of the AP mailbox (for example ap@yourcompany.com).",
    "Find Rules, Filters or Forwarding.",
    `Create a rule: when an email has an attachment, forward it to: ${address}`,
    `If your email system sends a confirmation code to that address, it will appear on this page in ${brand.name}.`,
  ];
}

function supplierNote(companyName: string, address: string) {
  return `Hello,

To help us process your invoices faster, please send all invoices and statements for ${companyName} to:

${address}

Please attach invoices as PDFs. You can keep copying your usual contact if you like.

Thank you!
${companyName}`;
}

export default async function EmailSetupPage({ searchParams }: { searchParams: Promise<{ provider?: string }> }) {
  const { provider: chosen } = await searchParams;
  const { repo, user } = await requireContext();
  const company = await repo.getCompany();
  const address = inboundAddress(company.inboundSlug);
  const detected = await detectMailProvider(user.email);
  const provider: MailProvider = chosen === "google" || chosen === "microsoft" || chosen === "other" ? chosen : detected;

  const back = (
    <Link href="/inbox" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-text">
      <ArrowLeft className="size-4" /> AP Inbox
    </Link>
  );

  if (!address) {
    return (
      <>
        {back}
        <PageHeader title="Get invoices in by email" />
        <Notice title="Email-in isn't switched on yet">
          {brand.name} hasn&apos;t connected its email service yet. Once it has, your company&apos;s invoice address appears
          here automatically.
        </Notice>
      </>
    );
  }

  const steps = forwardingSteps(provider, address);
  const itEmail = `mailto:?subject=${encodeURIComponent(`Please set up invoice forwarding to ${brand.name}`)}&body=${encodeURIComponent(
    `Hi,\n\nWe've started using ${brand.name} for accounts payable. Could you forward supplier invoices from our AP mailbox to our ${brand.name} address?\n\nAddress: ${address}\n\nSteps (${NAMES[provider]}):\n${steps
      .map((s, i) => `${i + 1}. ${s}`)
      .join("\n")}\n\nThanks!`,
  )}`;
  const note = supplierNote(company.name, address);

  return (
    <>
      {back}
      <PageHeader
        title="Get invoices in by email"
        description={`Supplier invoices that reach ${brand.name} by email are read and matched to jobs automatically. You just review and confirm.`}
      />

      <Card className="mb-6 p-4">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Mail className="size-4" /> {company.name}&apos;s invoice address
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="break-all rounded-lg bg-surface-2 px-3 py-2 font-mono text-sm">{address}</p>
          <CopyButton text={address} label="Copy address" />
        </div>
        <p className="mt-2 text-xs text-muted">Only you and your team see this address. Treat it like a private mailbox.</p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  Forward from your AP mailbox <Badge tone="success">Recommended</Badge>
                </span>
              }
              description="Keep your current address. Suppliers don't need to change anything."
            />
            <div className="p-4">
              <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Email system">
                {(["google", "microsoft", "other"] as const).map((p) => (
                  <Link
                    key={p}
                    href={`/settings/email?provider=${p}`}
                    scroll={false}
                    role="tab"
                    aria-selected={p === provider}
                    className={cn(
                      "rounded-lg border border-border px-3 py-1.5 text-sm",
                      p === provider ? "bg-primary text-white" : "hover:bg-surface-2",
                    )}
                  >
                    {NAMES[p]}
                    {p === detected && p !== "other" && <span className="ml-1 text-xs opacity-75">(detected)</span>}
                  </Link>
                ))}
              </div>
              <ol className="space-y-3">
                {steps.map((s, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold">{i + 1}</span>
                    <span className="break-words pt-0.5">{s}</span>
                  </li>
                ))}
              </ol>
              <div className="mt-5 border-t border-border pt-4">
                <p className="text-sm font-medium">Someone else manages your email?</p>
                <a href={itEmail} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-2")}>
                  <Send /> Email these steps to them
                </a>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Or: have suppliers email us directly"
              description="Send this to your suppliers' billing contacts. Works alongside forwarding."
            />
            <div className="p-4">
              <pre className="whitespace-pre-wrap rounded-lg bg-surface-2 p-3 font-sans text-sm">{note}</pre>
              <div className="mt-3 flex flex-wrap gap-2">
                <CopyButton text={note} label="Copy message" />
                <a
                  href={`mailto:?subject=${encodeURIComponent(`New invoice email address for ${company.name}`)}&body=${encodeURIComponent(note)}`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <Send /> Open in email
                </a>
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <div className="lg:sticky lg:top-6">
            <p className="mb-2 text-sm font-semibold">Status</p>
            <LiveStatus provider={provider} />
          </div>
        </div>
      </div>
    </>
  );
}
