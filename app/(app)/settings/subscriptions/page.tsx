import { Check, CreditCard } from "lucide-react";
import { plans, subscriptionConfig } from "@/config/plans";
import { requireContext } from "@/lib/data/context";
import { setupStatus } from "@/lib/env";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { subscriptionSummary } from "@/lib/subscriptions";
import { planPrices } from "@/lib/payments/billing";
import { Badge, Button, Card, Notice } from "@/components/ui";
import { cn } from "@/lib/utils";
import { choosePlan, manageBilling } from "./actions";

export const dynamic = "force-dynamic";

const MESSAGES: Record<string, { tone: "success" | "danger" | "accent"; text: string }> = {
  success: { tone: "success", text: "Thanks! Your plan is being set up. It shows here within a minute." },
  "not-owner": { tone: "danger", text: "Only the company owner can change the plan or billing." },
  "not-configured": { tone: "accent", text: "Subscriptions aren't switched on yet. See the steps below." },
  failed: { tone: "danger", text: "Stripe didn't respond. Please try again in a minute." },
  portal: { tone: "danger", text: "The billing page couldn't open. If you haven't picked a plan yet, choose one below." },
};

export default async function SubscriptionsPage({ searchParams }: { searchParams: Promise<{ checkout?: string; error?: string }> }) {
  const { checkout, error } = await searchParams;
  const { repo, user } = await requireContext();
  const setup = setupStatus();
  const sub = await repo.getSubscription();
  const summary = subscriptionSummary(sub);
  const prices = setup.stripe && repo.mode !== "demo" ? await planPrices() : {};
  const isOwner = user.role === "owner";
  const ready = setup.stripe && setup.stripeWebhook && repo.mode !== "demo";
  const msg = checkout ? MESSAGES[checkout] : error ? MESSAGES[error] : null;
  const current = plans.find((p) => p.key === sub?.plan);

  return (
    <>
      <div className="mb-6">
        <h2 className="text-[1.75rem] font-bold tracking-tight">Subscriptions</h2>
        <p className="mt-1 text-[15px] text-muted">Your Payvio plan and billing.</p>
      </div>
      {msg && (
        <Notice tone={msg.tone} className="mb-4">
          {msg.text}
        </Notice>
      )}

      <Card className="mb-6 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted">Current plan</p>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight">
              {current?.name ?? "None"}
              <Badge tone={summary.tone}>{summary.label}</Badge>
            </p>
            <p className="mt-1 text-sm text-muted">
              {sub?.status === "trialing" && sub.trialEnd
                ? `Free trial until ${formatDate(sub.trialEnd.slice(0, 10))}. Your card is charged after that unless you cancel.`
                : sub?.cancelAtPeriodEnd && sub.currentPeriodEnd
                  ? `Ends on ${formatDate(sub.currentPeriodEnd.slice(0, 10))}.`
                  : sub?.currentPeriodEnd && summary.active
                    ? `Renews on ${formatDate(sub.currentPeriodEnd.slice(0, 10))}.`
                    : subscriptionConfig.trialDays
                      ? `Pick a plan to start your ${subscriptionConfig.trialDays}-day free trial.`
                      : "Pick a plan below."}
            </p>
          </div>
          {sub?.hasCustomer && isOwner && ready && (
            <form action={manageBilling}>
              <Button variant="outline">
                <CreditCard /> Manage billing
              </Button>
            </form>
          )}
        </div>
        {sub?.hasCustomer && <p className="mt-3 text-xs text-muted">Manage billing opens Stripe: change card, switch plans, download receipts or cancel.</p>}
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {plans.map((p) => {
          const price = prices[p.key];
          const isCurrent = sub?.plan === p.key && summary.active;
          return (
            <Card key={p.key} className={cn("flex flex-col p-6", isCurrent && "ring-2 ring-accent")}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-lg font-bold">{p.name}</p>
                {isCurrent && <Badge tone="success">Your plan</Badge>}
              </div>
              <p className="mt-1 text-sm text-muted">{p.description}</p>
              <p className="tabular mt-4 text-3xl font-bold tracking-tight">
                {price ? formatMoney(price.amountCents).replace(/\.00$/, "") : "-"}
                {price && <span className="text-base font-medium text-muted"> / {price.interval}</span>}
              </p>
              <ul className="mt-4 flex-1 space-y-2 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-success" /> {f}
                  </li>
                ))}
              </ul>
              <form action={choosePlan.bind(null, p.key)} className="mt-6">
                <Button className="w-full" variant={isCurrent ? "outline" : "accent"} disabled={!ready || !isOwner || isCurrent || !price}>
                  {isCurrent ? "Current plan" : summary.active ? `Switch to ${p.name}` : subscriptionConfig.trialDays && !sub?.hasCustomer ? "Start free trial" : `Choose ${p.name}`}
                </Button>
              </form>
            </Card>
          );
        })}
      </div>
      {summary.active && <p className="mt-3 text-xs text-muted">To switch plans while subscribed, use Manage billing so you&apos;re not charged twice.</p>}

      {!ready && (
        <Card className="mt-6 p-5 text-sm">
          <p className="font-semibold">Turning on subscriptions (one time, for all of Payvio)</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li className={cn(setup.stripe && "text-muted line-through")}>Add your Stripe secret key as STRIPE_SECRET_KEY in Vercel (same key as online payments).</li>
            <li>
              In Stripe → Product catalog, create a product for each plan with a monthly price. Copy each price ID (starts with price_) into Vercel as{" "}
              {plans.map((p) => p.priceEnv).join(" and ")}.
            </li>
            <li>In Stripe → Settings → Billing → Customer portal, turn the portal on (lets customers change card, switch plan and cancel).</li>
            <li className={cn(setup.stripeWebhook && "text-muted line-through")}>
              Add these events to the Stripe webhook: customer.subscription.created, customer.subscription.updated, customer.subscription.deleted (and set
              STRIPE_WEBHOOK_SECRET).
            </li>
            <li>Redeploy. The plan buttons switch on.</li>
          </ol>
          {repo.mode === "demo" && <p className="mt-2 text-muted">Subscriptions don&apos;t run in demo mode.</p>}
        </Card>
      )}
      {!isOwner && <p className="mt-4 text-sm text-muted">Only the company owner can change the plan.</p>}
    </>
  );
}
