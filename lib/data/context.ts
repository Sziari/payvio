import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { isDemo } from "@/lib/env";
import { DEMO_USER, DemoRepo, demoStore } from "@/lib/data/demo";
import { SupabaseRepo } from "@/lib/data/supabase";
import { createSupabaseAdmin, createSupabaseServer } from "@/lib/supabase/server";
import type { Repo, SessionUser } from "@/lib/data/repo";

export type AppContext = { repo: Repo; user: SessionUser };

/**
 * The signed-in user and their company's data.
 * Returns null (instead of redirecting) when not signed in or no company yet.
 */
export const loadContext = cache(async (): Promise<
  AppContext | { repo: null; user: { id: string; email: string | null } | null }
> => {
  if (isDemo) return { repo: new DemoRepo(), user: { ...DEMO_USER, ...demoStore().profile } };

  const db = await createSupabaseServer();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return { repo: null, user: null };

  const { data: membership } = await db
    .from("company_members")
    .select("company_id, role")
    .eq("user_id", user.id)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!membership) return { repo: null, user: { id: user.id, email: user.email ?? null } };

  return {
    // Invoice writes go through the server's own key, only after the checks in the app's actions.
    // Until the server key is verified (see /api/health) and 0004_lock_invoice_writes.sql is applied,
    // set INVOICE_WRITES_VIA_SERVER=false to keep writing invoices as the signed-in user.
    repo: new SupabaseRepo(
      db,
      membership.company_id,
      process.env.INVOICE_WRITES_VIA_SERVER === "true" ? createSupabaseAdmin() : db,
    ),
    user: {
      id: user.id,
      email: user.email ?? null,
      role: membership.role,
      fullName: (user.user_metadata?.full_name as string | undefined) ?? null,
      phone: (user.user_metadata?.phone as string | undefined) ?? null,
    },
  };
});

/** For pages and server actions: sends the user to sign in or set up a company if needed. */
export async function requireContext(): Promise<AppContext> {
  const ctx = await loadContext();
  if (!ctx.user) redirect("/login");
  if (!ctx.repo) redirect("/onboarding");
  return ctx as AppContext;
}
