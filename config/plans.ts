// Payvio subscription plans. Prices live in Stripe (Products → add a monthly price),
// and each plan points at its price through an environment variable, e.g. STRIPE_PRICE_STARTER=price_123.
// Edit names, descriptions and feature lists here.
export const plans = [
  {
    key: "starter",
    name: "Starter",
    description: "For small subs getting their AP and cash under control.",
    priceEnv: "STRIPE_PRICE_STARTER",
    features: ["AP inbox with AI invoice reading", "Job costs and 13-week cash forecast", "Invoices, estimates and change orders", "Up to 3 users"],
  },
  {
    key: "pro",
    name: "Pro",
    description: "For growing subs running many jobs at once.",
    priceEnv: "STRIPE_PRICE_PRO",
    features: ["Everything in Starter", "Bank feed and QuickBooks sync", "Online payments from clients", "Executive dashboard", "Unlimited users"],
  },
] as const;

export type PlanKey = (typeof plans)[number]["key"];

export const subscriptionConfig = {
  /** Free trial for a company's first subscription. 0 = no trial. */
  trialDays: 14,
};
