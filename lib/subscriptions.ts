// Subscription status in plain English. Pure helpers.
export type CompanySubscription = {
  plan: string | null;
  status: string | null;
  currentPeriodEnd: string | null;
  trialEnd: string | null;
  cancelAtPeriodEnd: boolean;
  hasCustomer: boolean;
};

export function subscriptionSummary(s: CompanySubscription | null): { label: string; tone: "success" | "primary" | "danger" | "neutral"; active: boolean } {
  switch (s?.status) {
    case "trialing":
      return { label: "Free trial", tone: "primary", active: true };
    case "active":
      return { label: s.cancelAtPeriodEnd ? "Active, ends at period end" : "Active", tone: s.cancelAtPeriodEnd ? "primary" : "success", active: true };
    case "past_due":
      return { label: "Payment failed: update your card", tone: "danger", active: true };
    case "unpaid":
    case "incomplete":
    case "incomplete_expired":
      return { label: "Payment needed", tone: "danger", active: false };
    case "canceled":
      return { label: "Canceled", tone: "neutral", active: false };
    case "paused":
      return { label: "Paused", tone: "neutral", active: false };
    default:
      return { label: "No plan yet", tone: "neutral", active: false };
  }
}
