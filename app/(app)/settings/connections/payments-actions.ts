"use server";

import { redirect } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { dashboardLink, onboardingLink, stripeConfigured } from "@/lib/payments/stripe";

const canManage = (role: string) => role === "owner" || role === "office_manager";

/** "Get paid online": create the company's Stripe account (first time) and open Stripe's setup screens. */
export async function startStripeSetup() {
  const { repo, user } = await requireContext();
  if (!canManage(user.role)) redirect("/settings/connections?stripe=not-allowed");
  if (!stripeConfigured()) redirect("/settings/connections?stripe=not-configured");
  const company = await repo.getCompany();
  let url: string;
  try {
    const link = await onboardingLink(company, user.email);
    if (link.accountId !== company.stripeAccountId) await repo.updateCompany({ stripeAccountId: link.accountId });
    url = link.url;
  } catch (e) {
    console.error("Stripe setup failed", e instanceof Error ? e.message : e);
    redirect("/settings/connections?stripe=failed");
  }
  redirect(url);
}

/** Stripe's own dashboard for the company: payouts, bank account, tax forms. */
export async function openStripeDashboard() {
  const { repo, user } = await requireContext();
  if (!canManage(user.role)) redirect("/settings/connections?stripe=not-allowed");
  const company = await repo.getCompany();
  if (!company.stripeAccountId) redirect("/settings/connections");
  let url: string;
  try {
    url = await dashboardLink(company.stripeAccountId);
  } catch {
    redirect("/settings/connections?stripe=failed");
  }
  redirect(url);
}
