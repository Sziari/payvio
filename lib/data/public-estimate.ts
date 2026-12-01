import "server-only";
import { isDemo } from "@/lib/env";
import { demoStore } from "@/lib/data/demo";
import { map } from "@/lib/data/supabase";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { estimateToSov, type Estimate } from "@/lib/estimates";
import { sovTotal, type SovLine } from "@/lib/schedule-of-values";
import type { Company, Job } from "@/lib/types";

// The client's estimate link (/e/<token>) works without signing in. The token is long and random.

const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

type ClientInfo = { name: string; address: string | null } | null;

export async function estimateByToken(token: string): Promise<{ est: Estimate; company: Company; job: Job | null; client: ClientInfo } | null> {
  if (!TOKEN.test(token)) return null;
  if (isDemo) {
    const s = demoStore();
    const est = s.estimates.find((e) => e.publicToken === token && e.status !== "draft");
    if (!est) return null;
    const job = s.jobs.find((j) => j.id === est.jobId) ?? null;
    const c = job ? s.clients.find((x) => x.id === job.clientId) : undefined;
    return { est, company: s.company, job, client: c ? { name: c.name, address: c.address } : job?.customer ? { name: job.customer, address: null } : null };
  }
  const db = createSupabaseAdmin();
  const { data: row } = await db.from("estimates").select("*").eq("public_token", token).neq("status", "draft").maybeSingle();
  if (!row) return null;
  const [{ data: c }, { data: j }] = await Promise.all([
    db.from("companies").select("*").eq("id", row.company_id).single(),
    db.from("jobs").select("*").eq("id", row.job_id).eq("company_id", row.company_id).maybeSingle(),
  ]);
  if (!c) return null;
  // Only the client's name and address (shown on the estimate)
  const { data: cl } = j?.client_id
    ? await db.from("clients").select("name, address").eq("id", j.client_id).eq("company_id", row.company_id).maybeSingle()
    : { data: null };
  const client: ClientInfo = cl ? { name: cl.name, address: cl.address } : j?.customer ? { name: j.customer, address: null } : null;
  return { est: map.estimate(row), company: map.company(c), job: j ? map.job(j) : null, client };
}

export async function markEstimateViewed(token: string): Promise<void> {
  const now = new Date().toISOString();
  if (isDemo) {
    const e = demoStore().estimates.find((x) => x.publicToken === token);
    if (e && !e.viewedAt && e.status === "sent") e.viewedAt = now;
    return;
  }
  await createSupabaseAdmin().from("estimates").update({ viewed_at: now }).eq("public_token", token).is("viewed_at", null).eq("status", "sent");
}

/** If the job has no schedule of values yet, the accepted estimate becomes it. */
function withEstimate(current: SovLine[], est: Estimate): SovLine[] | null {
  if (current.some((l) => !l.changeOrder)) return null;
  return [...estimateToSov(est), ...current];
}

/** The client accepts (with their name) or declines. Only an estimate waiting for the client, and only once. */
export async function respondToEstimate(token: string, accept: boolean, name: string, reason: string): Promise<string | null> {
  if (!TOKEN.test(token)) return "This link isn't valid.";
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  if (isDemo) {
    const s = demoStore();
    const est = s.estimates.find((e) => e.publicToken === token);
    if (!est || est.status !== "sent") return "This estimate can't be answered any more.";
    if (accept && est.expiresOn && est.expiresOn < today) return "This estimate has expired. Please ask for an updated one.";
    Object.assign(est, accept ? { status: "accepted", acceptedAt: now, acceptedByName: name } : { status: "declined", declinedAt: now, declineReason: reason || null });
    const job = s.jobs.find((j) => j.id === est.jobId);
    const sov = accept && job ? withEstimate(job.scheduleOfValues ?? [], est) : null;
    if (job && sov) Object.assign(job, { scheduleOfValues: sov, contractCents: sovTotal(sov) });
    return null;
  }

  const db = createSupabaseAdmin();
  if (accept) {
    const { data: cur } = await db.from("estimates").select("expires_on").eq("public_token", token).maybeSingle();
    if (cur?.expires_on && cur.expires_on < today) return "This estimate has expired. Please ask for an updated one.";
  }
  const { data: rows, error } = await db
    .from("estimates")
    .update({
      status: accept ? "accepted" : "declined",
      ...(accept ? { accepted_at: now, accepted_by_name: name } : { declined_at: now, decline_reason: reason || null }),
      updated_at: now,
    })
    .eq("public_token", token)
    .eq("status", "sent")
    .select("*");
  if (error) return "Something went wrong. Please try again.";
  if (!rows?.length) return "This estimate can't be answered any more.";
  if (accept) {
    const est = map.estimate(rows[0]);
    const { data: j } = await db.from("jobs").select("schedule_of_values").eq("id", rows[0].job_id).eq("company_id", rows[0].company_id).single();
    const sov = withEstimate(j?.schedule_of_values ?? [], est);
    if (sov) await db.from("jobs").update({ schedule_of_values: sov, contract_cents: sovTotal(sov) }).eq("id", rows[0].job_id).eq("company_id", rows[0].company_id);
  }
  return null;
}
