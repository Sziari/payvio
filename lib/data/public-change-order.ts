import "server-only";
import { isDemo } from "@/lib/env";
import { demoStore } from "@/lib/data/demo";
import { map } from "@/lib/data/supabase";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { changeOrderSovEntries, type ChangeOrder } from "@/lib/change-orders";
import { sovTotal, withChangeOrder } from "@/lib/schedule-of-values";
import type { Company, Job } from "@/lib/types";

// The client's approval link (/co/<token>) works without signing in. The token is long and random,
// and shows only that one change order (plus the sender's company details and the job).

const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

export async function changeOrderByToken(token: string): Promise<{ co: ChangeOrder; company: Company; job: Job | null } | null> {
  if (!TOKEN.test(token)) return null;
  if (isDemo) {
    const s = demoStore();
    const co = s.changeOrders.find((c) => c.publicToken === token && c.status !== "draft");
    if (!co) return null;
    return { co, company: s.company, job: s.jobs.find((j) => j.id === co.jobId) ?? null };
  }
  const db = createSupabaseAdmin();
  const { data: row } = await db.from("change_orders").select("*").eq("public_token", token).neq("status", "draft").maybeSingle();
  if (!row) return null;
  const [{ data: c }, { data: j }] = await Promise.all([
    db.from("companies").select("*").eq("id", row.company_id).single(),
    db.from("jobs").select("*").eq("id", row.job_id).eq("company_id", row.company_id).maybeSingle(),
  ]);
  if (!c) return null;
  return { co: map.changeOrder(row), company: map.company(c), job: j ? map.job(j) : null };
}

export async function markChangeOrderViewed(token: string): Promise<void> {
  const now = new Date().toISOString();
  if (isDemo) {
    const co = demoStore().changeOrders.find((c) => c.publicToken === token);
    if (co && !co.viewedAt && co.status === "sent") co.viewedAt = now;
    return;
  }
  await createSupabaseAdmin().from("change_orders").update({ viewed_at: now }).eq("public_token", token).is("viewed_at", null).eq("status", "sent");
}

/**
 * The client approves (with their name) or declines. Only a change order waiting for approval can be answered,
 * and only once. Approval adds its lines to the job's schedule of values.
 */
export async function respondToChangeOrder(token: string, approve: boolean, name: string, reason: string): Promise<string | null> {
  if (!TOKEN.test(token)) return "This link isn't valid.";
  const now = new Date().toISOString();
  const patch = approve
    ? { status: "approved" as const, approvedAt: now, approvedByName: name }
    : { status: "declined" as const, declinedAt: now, declineReason: reason || null };

  if (isDemo) {
    const s = demoStore();
    const co = s.changeOrders.find((c) => c.publicToken === token);
    if (!co || co.status !== "sent") return "This change order can't be answered any more.";
    Object.assign(co, patch);
    const job = s.jobs.find((j) => j.id === co.jobId);
    if (approve && job) {
      job.scheduleOfValues = withChangeOrder(job.scheduleOfValues ?? [], changeOrderSovEntries(co));
      job.contractCents = sovTotal(job.scheduleOfValues);
    }
    return null;
  }

  const db = createSupabaseAdmin();
  // Conditional update: only if still waiting, so a double click or a second visit can't apply it twice
  const { data: rows, error } = await db
    .from("change_orders")
    .update({
      status: patch.status,
      ...(approve ? { approved_at: now, approved_by_name: name } : { declined_at: now, decline_reason: reason || null }),
      updated_at: now,
    })
    .eq("public_token", token)
    .eq("status", "sent")
    .select("*");
  if (error) return "Something went wrong. Please try again.";
  if (!rows?.length) return "This change order can't be answered any more.";
  if (approve) {
    const co = map.changeOrder(rows[0]);
    const { data: j } = await db.from("jobs").select("schedule_of_values").eq("id", rows[0].job_id).eq("company_id", rows[0].company_id).single();
    const sov = withChangeOrder(j?.schedule_of_values ?? [], changeOrderSovEntries(co));
    await db.from("jobs").update({ schedule_of_values: sov, contract_cents: sovTotal(sov) }).eq("id", rows[0].job_id).eq("company_id", rows[0].company_id);
  }
  return null;
}
