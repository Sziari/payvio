import "server-only";
import { isDemo } from "@/lib/env";
import { demoStore } from "@/lib/data/demo";
import { map } from "@/lib/data/supabase";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import type { CustomerInvoice } from "@/lib/customer-invoices";
import type { Company, Job } from "@/lib/types";

// The client's view link (/i/<token>) works without signing in. The token is long and random,
// and only that one invoice (plus the sender's company name/address and the job) is shown.

const TOKEN = /^[A-Za-z0-9_-]{20,100}$|^demo-token-\d+$/;

export async function invoiceByToken(
  token: string,
): Promise<{ invoice: CustomerInvoice; company: Company; job: Job | null } | null> {
  if (!TOKEN.test(token)) return null;
  if (isDemo) {
    const s = demoStore();
    const invoice = s.customerInvoices.find((i) => i.publicToken === token && i.status !== "draft");
    if (!invoice) return null;
    return { invoice, company: s.company, job: s.jobs.find((j) => j.id === invoice.jobId) ?? null };
  }
  const db = createSupabaseAdmin();
  const { data: row } = await db.from("customer_invoices").select("*").eq("public_token", token).neq("status", "draft").maybeSingle();
  if (!row) return null;
  const [{ data: c }, { data: j }] = await Promise.all([
    db.from("companies").select("*").eq("id", row.company_id).single(),
    row.job_id ? db.from("jobs").select("*").eq("id", row.job_id).eq("company_id", row.company_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!c) return null;
  return { invoice: map.customerInvoice(row), company: map.company(c), job: j ? map.job(j) : null };
}

/** First time the client opens the link: record it for the timeline. */
export async function markInvoiceViewed(token: string): Promise<void> {
  const now = new Date().toISOString();
  if (isDemo) {
    const inv = demoStore().customerInvoices.find((i) => i.publicToken === token);
    if (inv && !inv.viewedAt && inv.status !== "draft") inv.viewedAt = now;
    return;
  }
  await createSupabaseAdmin()
    .from("customer_invoices")
    .update({ viewed_at: now })
    .eq("public_token", token)
    .is("viewed_at", null)
    .neq("status", "draft");
}
