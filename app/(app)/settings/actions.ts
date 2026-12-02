"use server";

import { revalidatePath } from "next/cache";
import { roles, type Role } from "@/config/workflows";
import { requireContext } from "@/lib/data/context";
import { buildSampleData } from "@/lib/data/sample";
import { demoStore } from "@/lib/data/demo";
import { appUrl } from "@/lib/env";
import { createSupabaseAdmin, createSupabaseServer } from "@/lib/supabase/server";
import { MAX_LOGO_BYTES, logoType, removeLogoFile, storeLogo } from "@/lib/company-logo";

export type Result = { ok: true; message?: string } | { ok: false; error: string };

/** Adds the sample jobs, invoices, payments and recurring costs to a live company (for trying things out). */
export async function loadSampleData(): Promise<Result> {
  const { repo, user } = await requireContext();
  if (repo.mode === "demo") return { ok: false, error: "Demo mode already shows sample data." };
  if (user.role !== "owner") return { ok: false, error: "Only the owner can load sample data." };
  if ((await repo.listJobs()).length > 0) {
    return { ok: false, error: "Sample data can only be loaded into an empty company, so it never mixes with real jobs." };
  }
  const s = buildSampleData();
  const jobIds = new Map<string, string>();
  for (const j of s.jobs) {
    const { id, createdAt: _c, ...rest } = j;
    void _c;
    jobIds.set(id, (await repo.createJob(rest)).id);
  }
  for (const inv of s.invoices) {
    const { id: _id, createdAt: _c, ...rest } = inv;
    void _id; void _c;
    const vendor = rest.vendorName ? await repo.ensureVendor(rest.vendorName) : null;
    await repo.createInvoice({
      ...rest,
      vendorId: vendor?.id ?? null,
      jobId: rest.jobId ? (jobIds.get(rest.jobId) ?? null) : null,
      suggestedJobId: rest.suggestedJobId ? (jobIds.get(rest.suggestedJobId) ?? null) : null,
      approvals: rest.approvals.map((a) => ({ ...a, userId: user.id })),
    });
  }
  for (const p of s.payments) {
    const { id: _id, ...rest } = p;
    void _id;
    await repo.createPayment({ ...rest, jobId: rest.jobId ? (jobIds.get(rest.jobId) ?? null) : null });
  }
  for (const r of s.recurring) {
    const { id: _id, ...rest } = r;
    void _id;
    await repo.createRecurring(rest);
  }
  await repo.updateCompany({ startingCashCents: s.company.startingCashCents, minCashCents: s.company.minCashCents });
  revalidatePath("/", "layout");
  return { ok: true, message: "Sample data loaded. Look at the Dixon Warehouse Slab job: it should total $2,145.60." };
}

/** Owner adds a teammate. They get an email to set their password. */
export async function inviteTeammate(form: FormData): Promise<Result> {
  const { repo, user } = await requireContext();
  if (repo.mode === "demo") return { ok: false, error: "Invites work once Supabase is connected." };
  if (user.role !== "owner") return { ok: false, error: "Only the owner can add teammates." };
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const role = String(form.get("role") ?? "") as Role;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email." };
  if (!roles.includes(role)) return { ok: false, error: "Pick a role." };

  const admin = createSupabaseAdmin();
  const created = await admin.auth.admin.createUser({ email, email_confirm: true, password: crypto.randomUUID() + "Aa1!" });
  let userId = created.data.user?.id;
  if (!userId) {
    // Already has an account: find it
    const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    userId = data.users.find((u) => u.email?.toLowerCase() === email)?.id;
    if (!userId) return { ok: false, error: created.error?.message ?? "Couldn't create that user." };
  }
  const { error } = await admin
    .from("company_members")
    .upsert({ company_id: repo.companyId, user_id: userId, email, role }, { onConflict: "company_id,user_id" });
  if (error) return { ok: false, error: error.message };

  if (created.data.user) {
    const db = await createSupabaseServer();
    await db.auth.resetPasswordForEmail(email, { redirectTo: `${appUrl()}/auth/callback?next=/reset-password` });
  }
  revalidatePath("/settings");
  return {
    ok: true,
    message: created.data.user
      ? `Added. ${email} will get an email to set a password.`
      : `Added. ${email} already had an account and can sign in now.`,
  };
}

export async function changeRole(userId: string, role: Role): Promise<Result> {
  const { repo, user } = await requireContext();
  if (user.role !== "owner") return { ok: false, error: "Only the owner can change roles." };
  if (userId === user.id) return { ok: false, error: "You can't change your own role." };
  if (!roles.includes(role)) return { ok: false, error: "Unknown role." };
  const db = await createSupabaseServer();
  const { error } = await db.from("company_members").update({ role }).eq("company_id", repo.companyId).eq("user_id", userId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/settings");
  return { ok: true };
}

export async function removeTeammate(userId: string): Promise<Result> {
  const { repo, user } = await requireContext();
  if (user.role !== "owner") return { ok: false, error: "Only the owner can remove teammates." };
  if (userId === user.id) return { ok: false, error: "You can't remove yourself." };
  const db = await createSupabaseServer();
  const { error } = await db.from("company_members").delete().eq("company_id", repo.companyId).eq("user_id", userId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/settings");
  return { ok: true };
}

/** Upload or replace the company logo (PNG or JPG, up to 2 MB). */
export async function uploadCompanyLogo(form: FormData): Promise<Result> {
  const { repo, user } = await requireContext();
  if (!["owner", "office_manager"].includes(user.role)) return { ok: false, error: "Only the owner or office manager can change the logo." };
  const file = form.get("logo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a logo file." };
  if (file.size > MAX_LOGO_BYTES) return { ok: false, error: "That file is over 2 MB. Try a smaller version of your logo." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = logoType(bytes);
  if (!mime) return { ok: false, error: "Please use a PNG or JPG file. (SVG and PDF logos can't go on invoices yet.)" };
  const company = await repo.getCompany();
  const path = await storeLogo(repo.companyId, bytes, mime);
  await repo.updateCompany({ logoPath: path });
  await removeLogoFile(company.logoPath);
  revalidatePath("/", "layout");
  return { ok: true, message: "Logo saved. It now appears on your invoices." };
}

export async function removeCompanyLogo(): Promise<Result> {
  const { repo, user } = await requireContext();
  if (!["owner", "office_manager"].includes(user.role)) return { ok: false, error: "Only the owner or office manager can change the logo." };
  const company = await repo.getCompany();
  await repo.updateCompany({ logoPath: null });
  await removeLogoFile(company.logoPath);
  revalidatePath("/", "layout");
  return { ok: true, message: "Logo removed." };
}

export async function saveProfile(form: FormData): Promise<Result> {
  const { repo } = await requireContext();
  const fullName = String(form.get("fullName") ?? "").trim().slice(0, 100);
  const phone = String(form.get("phone") ?? "").trim().slice(0, 40);
  if (repo.mode === "demo") {
    demoStore().profile = { fullName: fullName || null, phone: phone || null };
  } else {
    const db = await createSupabaseServer();
    const { error } = await db.auth.updateUser({ data: { full_name: fullName || null, phone: phone || null } });
    if (error) return { ok: false, error: error.message };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

export type BusinessInput = {
  name: string;
  email: string;
  showEmailOnDocuments: boolean;
  address: string;
  address2: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  licenseNumber: string;
  defaultInvoiceMemo: string;
  defaultPaymentTermsDays: string;
  defaultRetentionPercent: string;
  paymentPortalUrl: string;
  paymentPortalLabel: string;
  paymentInstructions: string;
};

export async function saveBusiness(input: BusinessInput): Promise<Result> {
  const { repo, user } = await requireContext();
  if (!["owner", "office_manager"].includes(user.role)) return { ok: false, error: "Only the owner or office manager can edit this." };
  const t = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "") || null;
  const name = t(input.name);
  if (!name) return { ok: false, error: "Business name can't be blank." };
  const email = t(input.email);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: "The business email doesn't look right." };
  const terms = t(input.defaultPaymentTermsDays, 4);
  const termsDays = terms === null ? null : Number(terms);
  if (termsDays !== null && (!Number.isInteger(termsDays) || termsDays < 0 || termsDays > 365)) {
    return { ok: false, error: "Payment terms should be a number of days, 0 to 365." };
  }
  const ret = t(input.defaultRetentionPercent, 6);
  const retention = ret === null ? null : Number(ret.replace("%", ""));
  if (retention !== null && (!Number.isFinite(retention) || retention < 0 || retention > 50)) {
    return { ok: false, error: "Retention should be between 0 and 50%." };
  }
  // Payment portal: a normal web address only (https), so a link on an invoice can't run anything
  let portal = t(input.paymentPortalUrl, 500);
  if (portal && !/^https?:\/\//i.test(portal)) portal = `https://${portal}`;
  if (portal) {
    try {
      const u = new URL(portal);
      if (u.protocol !== "https:" || !u.hostname.includes(".")) throw new Error();
      portal = u.toString();
    } catch {
      return { ok: false, error: "The payment portal link doesn't look right. Paste the full address, starting with https://" };
    }
  }
  await repo.updateCompany({
    paymentPortalUrl: portal,
    paymentPortalLabel: portal ? t(input.paymentPortalLabel, 40) : null,
    paymentInstructions: t(input.paymentInstructions, 1500),
    name,
    email,
    showEmailOnDocuments: input.showEmailOnDocuments !== false,
    address: t(input.address),
    address2: t(input.address2, 100),
    city: t(input.city, 100),
    state: t(input.state, 2)?.toUpperCase() ?? null,
    zip: t(input.zip, 10),
    phone: t(input.phone, 40),
    licenseNumber: t(input.licenseNumber, 60),
    defaultInvoiceMemo: t(input.defaultInvoiceMemo, 2000),
    defaultPaymentTermsDays: termsDays,
    defaultRetentionPercent: retention,
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}
