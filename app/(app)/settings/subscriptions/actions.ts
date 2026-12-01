"use server";

import { redirect } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { billingPortal, subscriptionCheckout } from "@/lib/payments/billing";
import { stripeConfigured } from "@/lib/payments/stripe";

/** Only the owner picks and pays for the plan. */
async function owner() {
  const ctx = await requireContext();
  if (ctx.user.role !== "owner") redirect("/settings/subscriptions?error=not-owner");
  if (!stripeConfigured() || ctx.repo.mode === "demo") redirect("/settings/subscriptions?error=not-configured");
  return ctx;
}

export async function choosePlan(plan: string) {
  const { repo, user } = await owner();
  const company = await repo.getCompany();
  let url: string;
  try {
    url = await subscriptionCheckout(company.id, company.name, company.email ?? user.email, plan);
  } catch (e) {
    console.error("Subscription checkout failed", e instanceof Error ? e.message : e);
    redirect("/settings/subscriptions?error=failed");
  }
  redirect(url);
}

export async function manageBilling() {
  const { repo } = await owner();
  const company = await repo.getCompany();
  let url: string;
  try {
    url = await billingPortal(company.id);
  } catch (e) {
    console.error("Billing portal failed", e instanceof Error ? e.message : e);
    redirect("/settings/subscriptions?error=portal");
  }
  redirect(url);
}
