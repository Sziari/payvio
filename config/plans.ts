// Payvio subscription plans. Payvio creates the matching product and price in Stripe by itself
// (found again by lookupKey). To change a price: change amountCents AND bump the lookupKey version (_v2),
// so Stripe gets a new price; existing subscribers keep their old price until they switch.
// Optional: point a plan at a price you made in Stripe with its env variable (e.g. STRIPE_PRICE_STARTER=price_123).
// PRICES BELOW ARE PLACEHOLDERS: set your real prices before going live.
import { features } from "./features";

export const plans = [
  {
    key: "starter",
    name: "Starter",
    description: "For small subs getting their AP and cash under control.",
    priceEnv: "STRIPE_PRICE_STARTER",
    amountCents: 14_900, // $149 / month (placeholder)
    interval: "month",
    lookupKey: "payvio_starter_monthly_v1",
    features: ["AP inbox with AI invoice reading", "Job costs and 13-week cash forecast", "Invoices, estimates and change orders", "Up to 3 users"],
  },
  {
    key: "pro",
    name: "Pro",
    description: "For growing subs running many jobs at once.",
    priceEnv: "STRIPE_PRICE_PRO",
    amountCents: 29_900, // $299 / month (placeholder)
    interval: "month",
    lookupKey: "payvio_pro_monthly_v1",
    features: ["Everything in Starter", features.quickbooksComingSoon ? "Bank feed (QuickBooks sync coming soon)" : "Bank feed and QuickBooks sync", "Online payments from clients", "Executive dashboard", "Unlimited users"],
  },
] as const;

export type PlanKey = (typeof plans)[number]["key"];

export const subscriptionConfig = {
  /** Free trial for a company's first subscription. 0 = no trial. */
  trialDays: 14,
};
