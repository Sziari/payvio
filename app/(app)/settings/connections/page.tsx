import { BookOpen, CheckCircle2, Circle, ExternalLink } from "lucide-react";
import { features } from "@/config/features";
import { costTypes } from "@/config/workflows";
import { requireContext } from "@/lib/data/context";
import { formatDate } from "@/lib/dates";
import { setupStatus } from "@/lib/env";
import { formatMoney } from "@/lib/money";
import { listExpenseAccounts, readyForQuickBooks, redirectUri, type QboAccount } from "@/lib/integrations/quickbooks";
import { Badge, Button, Card, CardHeader, Notice, PageHeader, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import { qboImportVendors, qboPushBills, saveAccountMapping } from "./actions";
import { ActionButton, DisconnectButton, IncludeToggle, PlaidConnectButton, SyncBankButton } from "./connect-buttons";
import { MappingForm } from "./mapping-form";
import { openStripeDashboard, startStripeSetup } from "./payments-actions";
import { enableSandboxPlaidPayouts } from "./plaid-payouts-actions";
import { plaidIsSandbox } from "@/lib/integrations/plaid";
import { plaidPayoutReady } from "@/lib/payments/online";
import { accountStatus, stripeConfigured } from "@/lib/payments/stripe";
import { paymentsConfig } from "@/config/payments";

const STRIPE_MESSAGES: Record<string, { tone: "success" | "danger" | "accent"; text: string }> = {
  return: { tone: "accent", text: "Welcome back from Stripe. If anything is still missing, press Finish setup." },
  refresh: { tone: "accent", text: "That Stripe link expired. Press the button again to continue." },
  failed: { tone: "danger", text: "Stripe didn't respond. Please try again in a minute." },
  "not-configured": { tone: "accent", text: "Online payments aren't switched on yet. See the steps below." },
  "not-allowed": { tone: "danger", text: "Only the owner or office manager can set up online payments." },
  "connect-off": {
    tone: "accent",
    text: "Payvio's Stripe account needs Connect switched on before companies can get paid online. The Payvio admin turns it on once at dashboard.stripe.com → Connect.",
  },
};

const QBO_MESSAGES: Record<string, { tone: "success" | "danger" | "accent"; text: string }> = {
  connected: { tone: "success", text: "QuickBooks is connected." },
  cancelled: { tone: "accent", text: "QuickBooks connection was cancelled." },
  expired: { tone: "danger", text: "That sign-in took too long or came from another tab. Please press Connect again." },
  failed: { tone: "danger", text: "QuickBooks didn't finish connecting. Please try again." },
  "in-use": { tone: "danger", text: "That QuickBooks company is already connected to a different Payvio account." },
  "not-configured": { tone: "accent", text: "QuickBooks keys aren't set yet. See the steps below." },
  "not-allowed": { tone: "danger", text: "Only the owner or office manager can connect QuickBooks." },
};

function Step({ done, children }: { done: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-2">
      {done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <Circle className="mt-0.5 size-4 shrink-0 text-muted" />}
      <span className={cn(done && "text-muted line-through")}>{children}</span>
    </li>
  );
}

function Env({ children }: { children: React.ReactNode }) {
  return <code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs">{children}</code>;
}

export default async function ConnectionsPage({ searchParams }: { searchParams: Promise<{ qbo?: string; stripe?: string; plaidpay?: string; why?: string }> }) {
  const { qbo: qboParam, stripe: stripeParam, plaidpay: plaidPayParam, why: plaidPayWhy } = await searchParams;
  const { repo, user } = await requireContext();
  const setup = setupStatus();
  const canManage = ["owner", "office_manager"].includes(user.role);
  const [connections, accounts, transactions, invoices, company] = await Promise.all([
    repo.listConnections(),
    repo.listBankAccounts(),
    repo.listBankTransactions(15),
    repo.listInvoices(),
    repo.getCompany(),
  ]);
  const banks = connections.filter((c) => c.provider === "plaid");
  const qbo = connections.find((c) => c.provider === "quickbooks");
  const toSend = invoices.filter(readyForQuickBooks).length;
  let qboAccounts: QboAccount[] = [];
  let qboAccountsError: string | null = null;
  if (qbo && setup.quickbooks) {
    try {
      qboAccounts = await listExpenseAccounts(repo.companyId);
    } catch (e) {
      qboAccountsError = e instanceof Error ? e.message : "Couldn't load QuickBooks accounts.";
    }
  }
  const qboMsg = qboParam ? QBO_MESSAGES[qboParam] : null;

  // Online payments: refresh the company's Stripe status until it's ready (Stripe finishes checks in the background)
  let stripeReady = !!company.stripeChargesEnabled;
  let stripeSubmitted = !!company.stripeDetailsSubmitted;
  if (stripeConfigured() && company.stripeAccountId && !stripeReady) {
    try {
      const st = await accountStatus(company.stripeAccountId);
      if (st.chargesEnabled !== stripeReady || st.detailsSubmitted !== stripeSubmitted) {
        await repo.updateCompany({ stripeChargesEnabled: st.chargesEnabled, stripeDetailsSubmitted: st.detailsSubmitted });
      }
      stripeReady = st.chargesEnabled;
      stripeSubmitted = st.detailsSubmitted;
    } catch {
      // Stripe unreachable: show what we last knew
    }
  }
  const stripeMsg = stripeParam ? STRIPE_MESSAGES[stripeParam] : null;

  return (
    <>
      <PageHeader title="Connections" description="Connect your bank and QuickBooks so you don't have to type numbers twice." />
      {stripeMsg && (
        <Notice tone={stripeReady && stripeParam === "return" ? "success" : stripeMsg.tone} className="mb-4">
          {stripeReady && stripeParam === "return" ? "Online payments are on. Clients can now pay your invoices from the link." : stripeMsg.text}
        </Notice>
      )}
      {qboMsg && (
        <Notice tone={qboMsg.tone} className="mb-4">
          {qboMsg.text}
        </Notice>
      )}
      {!canManage && (
        <Notice tone="neutral" className="mb-4">
          Only the owner or office manager can connect or disconnect accounts.
        </Notice>
      )}

      <div className="space-y-6">
        {/* ---------------- Bank ---------------- */}
        {features.bankFeed && (
          <Card>
            <CardHeader
              title="Bank accounts"
              description="Your real bank balance becomes 'cash on hand' on the dashboard and the starting point of the forecast."
              action={banks.length > 0 ? <SyncBankButton /> : null}
            />
            <div className="p-4">
              {!setup.plaid ? (
                <Notice title="One-time setup needed (about 15 minutes)">
                  <p>Bank connections go through Plaid, the service most finance apps use. To turn it on:</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5">
                    <li>
                      Sign up free at{" "}
                      <a href="https://dashboard.plaid.com/signup" target="_blank" className="underline">
                        dashboard.plaid.com
                      </a>
                      .
                    </li>
                    <li>Copy your <b>client_id</b> and <b>Sandbox secret</b> from Developers → Keys.</li>
                    <li>
                      Add them as <Env>PLAID_CLIENT_ID</Env> and <Env>PLAID_SECRET</Env> (and <Env>PLAID_ENV=sandbox</Env>) in
                      .env.local and in Vercel, then restart.
                    </li>
                    <li>Test with Plaid&apos;s sandbox bank (username <Env>user_good</Env>, password <Env>pass_good</Env>). Ask Plaid for production access before using real banks.</li>
                  </ol>
                </Notice>
              ) : (
                <>
                  {banks.length === 0 && (
                    <p className="mb-4 text-sm text-muted">
                      Press the button, pick your bank, and sign in on Plaid&apos;s secure screen. {""}
                      Payvio never sees your bank password and can only read balances and transactions, never move money.
                    </p>
                  )}
                  {banks.map((b) => {
                    const accts = accounts.filter((a) => a.connectionId === b.id);
                    return (
                      <div key={b.id} className="mb-4 rounded-lg border border-border">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                          <div>
                            <p className="font-medium">{b.displayName ?? "Bank"}</p>
                            <p className="text-xs text-muted">
                              {b.lastSyncedAt ? `Updated ${formatDate(b.lastSyncedAt.slice(0, 10))}` : "Not updated yet"}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-start gap-2">
                            {b.status !== "active" && <Badge tone="danger">{b.status === "needs_reauth" ? "Needs sign-in" : "Error"}</Badge>}
                            {canManage && b.status === "needs_reauth" && <PlaidConnectButton reconnectId={b.id} label="Reconnect" />}
                            {canManage && <DisconnectButton id={b.id} name={b.displayName ?? "this bank"} />}
                          </div>
                        </div>
                        {b.lastError && <p className="px-4 pt-2 text-xs text-danger">{b.lastError}</p>}
                        <ul className="divide-y divide-border">
                          {accts.map((a) => (
                            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
                              <span>
                                {a.name} {a.mask && <span className="text-muted">••{a.mask}</span>}
                                <span className="ml-2 text-xs capitalize text-muted">{a.subtype ?? a.type}</span>
                              </span>
                              <span className="flex items-center gap-4">
                                <IncludeToggle id={a.id} included={a.includeInCash} />
                                <span className="tabular font-medium">{formatMoney(a.availableCents ?? a.currentCents)}</span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                  {canManage && <PlaidConnectButton label={banks.length ? "Connect another bank" : "Connect your bank"} />}
                  {transactions.length > 0 && (
                    <details className="mt-4 text-sm">
                      <summary className="cursor-pointer font-medium">Recent bank transactions</summary>
                      <ul className="mt-2 divide-y divide-border">
                        {transactions.map((t) => (
                          <li key={t.id} className="flex justify-between gap-2 py-1.5">
                            <span className="min-w-0 truncate">
                              <span className="text-muted">{formatDate(t.date)}</span> · {t.name}
                              {t.pending && <Badge className="ml-2">Pending</Badge>}
                            </span>
                            {/* Plaid: positive = money out */}
                            <span className={cn("tabular shrink-0", t.amountCents > 0 ? "text-danger" : "text-success")}>
                              {formatMoney(-t.amountCents)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </>
              )}
            </div>
          </Card>
        )}

        {/* ---------------- Pay by bank with Plaid ---------------- */}
        <Card id="plaid-pay">
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                Get paid by bank (Plaid)
                {setup.plaid && plaidIsSandbox() && <Badge tone="accent">Test mode</Badge>}
                {plaidPayoutReady(company) && <Badge tone="success">On</Badge>}
              </span>
            }
            description="Your client (GC) opens the invoice link, signs in to their own bank with Plaid and pays by ACH. The money goes into your own Plaid account, then to your bank. It never goes through Payvio."
          />
          <div className="space-y-3 p-4 text-sm">
            {plaidPayParam === "failed" && <Notice tone="danger">Plaid didn&apos;t accept that{plaidPayWhy ? `: ${plaidPayWhy}` : "."}</Notice>}
            {plaidPayParam === "not-allowed" && <Notice tone="danger">Only the owner or office manager can turn this on, and only in test mode for now.</Notice>}
            {!setup.plaid ? (
              <p>Add the Plaid keys first (see Bank accounts above).</p>
            ) : !plaidIsSandbox() ? (
              <p>Live bank payments with Plaid are coming soon. Plaid must approve Payvio for Transfer for Platforms first.</p>
            ) : plaidPayoutReady(company) ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-success" /> Test mode: clients see &quot;Pay by bank with Plaid&quot; on your invoice links (Plaid&apos;s test business, fake money).
                </p>
                {canManage && (
                  <a href="/settings/connections/plaid-test" className={buttonVariants({ variant: "outline", size: "sm" })}>
                    Run a test payment
                  </a>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p>
                  {company.plaidOriginatorId
                    ? `Plaid's business check status: ${company.plaidOriginatorStatus ?? "unknown"}.`
                    : "Test mode uses Plaid's ready-made test business, so you can try the whole flow with fake banks. No real money moves."}
                </p>
                {canManage && (
                  <form action={enableSandboxPlaidPayouts}>
                    <Button>Turn on (test mode)</Button>
                  </form>
                )}
              </div>
            )}
          </div>
        </Card>

        {/* ---------------- Online payments ---------------- */}
        <Card>
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                Get paid online
                {setup.stripe && setup.stripeMode === "test" && <Badge tone="accent">Test mode</Badge>}
                {stripeReady && <Badge tone="success">On</Badge>}
              </span>
            }
            description="Clients pay your invoices from the link with a bank transfer (or a card for smaller amounts). The money goes to your bank, and the invoice marks itself paid."
          />
          <div className="space-y-3 p-4 text-sm">
            {!setup.stripe ? (
              <div className="space-y-2">
                <p>Online payments go through Stripe, which checks each business and sends the money to its bank. To turn it on (one time, for all of Payvio):</p>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>
                    Create a Stripe account at{" "}
                    <a href="https://dashboard.stripe.com/register" target="_blank" className="underline">
                      dashboard.stripe.com
                    </a>{" "}
                    and turn on <strong>Connect</strong> (choose platform / marketplace, Express accounts).
                  </li>
                  <li>
                    In Stripe, open Developers → API keys and copy the <strong>Secret key</strong> (starts with <Env>sk_test_</Env> while testing).
                  </li>
                  <li>
                    In Vercel → Settings → Environment Variables, add <Env>STRIPE_SECRET_KEY</Env>. Never paste it in chat or email.
                  </li>
                  <li>Redeploy. A &quot;Set up online payments&quot; button appears here.</li>
                </ol>
              </div>
            ) : stripeReady ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-success" /> Clients can pay your invoices online. Bank transfers always; cards up to{" "}
                  {formatMoney(paymentsConfig.cardMaxCents)}.
                </p>
                {canManage && (
                  <form action={openStripeDashboard}>
                    <Button variant="outline" size="sm">
                      Payouts and bank account <ExternalLink />
                    </Button>
                  </form>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p>
                  {company.stripeAccountId
                    ? stripeSubmitted
                      ? "Stripe is checking your details. This usually takes a few minutes; refresh this page to check."
                      : "Stripe needs a few more details (business info and the bank account to pay you)."
                    : "Takes about 10 minutes. Stripe asks for your business details, the owner's info and the bank account where you want to get paid."}
                </p>
                {canManage ? (
                  <form action={startStripeSetup}>
                    <Button>{company.stripeAccountId ? "Finish setup" : "Set up online payments"}</Button>
                  </form>
                ) : (
                  <Button disabled>Set up online payments</Button>
                )}
              </div>
            )}
          </div>
        </Card>

        {/* ---------------- QuickBooks ---------------- */}
        {features.quickbooksSync && (
          <Card>
            <CardHeader
              title="QuickBooks Online"
              description="Send confirmed invoices to QuickBooks as bills, and bring your supplier list over."
            />
            <div className="p-4">
              {!setup.quickbooks ? (
                <Notice title="One-time setup needed (about 20 minutes)">
                  <ol className="list-decimal space-y-1 pl-5">
                    <li>
                      Sign in at{" "}
                      <a href="https://developer.intuit.com" target="_blank" className="underline">
                        developer.intuit.com
                      </a>{" "}
                      with any Intuit account and create an app (choose &quot;QuickBooks Online and Payments&quot;, scope
                      &quot;Accounting&quot;).
                    </li>
                    <li>
                      Under Keys &amp; credentials → Redirect URIs, add: <Env>{redirectUri()}</Env>
                    </li>
                    <li>
                      Copy the Client ID and Client Secret into <Env>INTUIT_CLIENT_ID</Env> and <Env>INTUIT_CLIENT_SECRET</Env>, with{" "}
                      <Env>INTUIT_ENVIRONMENT=sandbox</Env> to test.
                    </li>
                    <li>Restart the app. A &quot;Connect to QuickBooks&quot; button appears here.</li>
                  </ol>
                </Notice>
              ) : !qbo ? (
                <div>
                  <p className="mb-4 text-sm text-muted">
                    You&apos;ll sign in to QuickBooks and pick your company. Payvio only adds bills and suppliers; it never deletes
                    anything in QuickBooks.
                  </p>
                  {canManage ? (
                    // A plain link: the browser goes to Intuit and comes back.
                    <a href="/api/quickbooks/connect" className={buttonVariants({ size: "lg", variant: "success" })}>
                      Connect to QuickBooks
                    </a>
                  ) : (
                    <Button disabled>Connect to QuickBooks</Button>
                  )}
                  {setup.quickbooksEnv === "sandbox" && (
                    <p className="mt-2 text-xs text-muted">Test mode: connects to an Intuit sandbox company.</p>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {qbo.displayName ?? "QuickBooks company"}{" "}
                        {qbo.status === "active" ? <Badge tone="success">Connected</Badge> : <Badge tone="danger">Connect again</Badge>}
                      </p>
                      <p className="text-xs text-muted">
                        {qbo.lastSyncedAt ? `Last sync ${formatDate(qbo.lastSyncedAt.slice(0, 10))}` : ""}
                      </p>
                      {qbo.lastError && <p className="mt-1 text-xs text-danger">{qbo.lastError}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {qbo.status !== "active" && canManage && (
                        <a href="/api/quickbooks/connect" className={buttonVariants({ size: "sm" })}>
                          Connect again
                        </a>
                      )}
                      {canManage && <DisconnectButton id={qbo.id} name="QuickBooks" />}
                    </div>
                  </div>

                  {canManage && (
                    <div className="flex flex-wrap gap-3">
                      <ActionButton action={qboImportVendors} icon="sync">
                        Import suppliers
                      </ActionButton>
                      <ActionButton action={qboPushBills} variant="primary">
                        Send {toSend} bill{toSend === 1 ? "" : "s"} to QuickBooks
                      </ActionButton>
                    </div>
                  )}

                  <div>
                    <p className="text-sm font-medium">Which QuickBooks account should each cost type go to?</p>
                    <p className="mb-3 text-xs text-muted">Set a default, and change any cost type that should go somewhere else.</p>
                    {qboAccountsError ? (
                      <Notice tone="danger">{qboAccountsError}</Notice>
                    ) : (
                      <MappingForm
                        accounts={qboAccounts}
                        mapping={company.qboExpenseAccounts}
                        costTypes={[...costTypes]}
                        action={saveAccountMapping}
                        disabled={!canManage}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </Card>
        )}

        {/* ---------------- Other services ---------------- */}
        <Card>
          <CardHeader title="Setup checklist" description="What's turned on for this app." />
          <ul className="space-y-2 p-4 text-sm">
            <Step done={setup.supabase}>
              Database and sign-in (Supabase): <Env>NEXT_PUBLIC_SUPABASE_URL</Env>, <Env>NEXT_PUBLIC_SUPABASE_ANON_KEY</Env>,{" "}
              <Env>SUPABASE_SERVICE_ROLE_KEY</Env>. Without it the app runs on sample data.
            </Step>
            <Step done={setup.anthropic}>
              AI invoice reading: <Env>ANTHROPIC_API_KEY</Env> from console.anthropic.com
            </Step>
            <Step done={setup.encryption}>
              Token encryption: <Env>TOKEN_ENCRYPTION_KEY</Env> (any long random text)
            </Step>
            <Step done={setup.plaid}>Bank connections: Plaid keys (above)</Step>
            <Step done={setup.quickbooks}>QuickBooks: Intuit keys (above)</Step>
            <Step done={setup.stripe}>Online payments and subscriptions: Stripe key (above)</Step>
            <Step done={setup.inboundEmail}>
              Email-in invoices: <Env>INBOUND_EMAIL_ADDRESS</Env> (Postmark inbound address) or <Env>INBOUND_EMAIL_DOMAIN</Env>, plus{" "}
              <Env>INBOUND_EMAIL_SECRET</Env>
            </Step>
          </ul>
          <div className="border-t border-border px-4 py-3 text-sm">
            <a
              href="https://github.com/Sziari/payvio/blob/main/docs/SETUP.md"
              target="_blank"
              className="inline-flex items-center gap-1 font-medium hover:underline"
            >
              <BookOpen className="size-4" /> Step-by-step setup guide <ExternalLink className="size-3" />
            </a>
          </div>
        </Card>
      </div>
    </>
  );
}
