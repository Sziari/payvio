import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CompanyPatch,
  CustomerInvoiceEvents,
  NewCustomerInvoice,
  NewChangeOrder,
  NewEstimate,
  EstimateEvents,
  ChangeOrderEvents,
  NewInvoice,
  NewClient,
  NewJob,
  NewPayment,
  NewRecurring,
  Repo,
} from "@/lib/data/repo";
import type { CustomerInvoice } from "@/lib/customer-invoices";
import type { ChangeOrder } from "@/lib/change-orders";
import type { Estimate } from "@/lib/estimates";
import type {
  BankAccount,
  BankTransaction,
  Company,
  Connection,
  DashboardLayout,
  ExpectedPayment,
  Invoice,
  Job,
  Client,
  Member,
  RecurringCost,
  Vendor,
} from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export const map = {
  company: (r: Row): Company => ({
    id: r.id, name: r.name, address: r.address, city: r.city, state: r.state, phone: r.phone,
    inboundSlug: r.inbound_slug, startingCashCents: num(r.starting_cash_cents), minCashCents: num(r.min_cash_cents),
    qboExpenseAccounts: r.qbo_expense_accounts ?? {}, logoPath: r.logo_path ?? null,
    email: r.email ?? null, showEmailOnDocuments: r.show_email_on_documents ?? true, address2: r.address2 ?? null,
    zip: r.zip ?? null, licenseNumber: r.license_number ?? null,
    defaultInvoiceMemo: r.default_invoice_memo ?? null,
    defaultPaymentTermsDays: r.default_payment_terms_days ?? null,
    defaultRetentionPercent: r.default_retention_percent === null || r.default_retention_percent === undefined ? null : Number(r.default_retention_percent),
    paymentPortalUrl: r.payment_portal_url ?? null, paymentPortalLabel: r.payment_portal_label ?? null, paymentInstructions: r.payment_instructions ?? null,
    stripeAccountId: r.stripe_account_id ?? null, stripeChargesEnabled: !!r.stripe_charges_enabled, stripeDetailsSubmitted: !!r.stripe_details_submitted,
    plaidOriginatorId: r.plaid_originator_id ?? null, plaidOriginatorStatus: r.plaid_originator_status ?? null,
  }),
  client: (r: Row): Client => ({
    id: r.id, name: r.name, email: r.email, clientType: r.client_type, additionalEmails: r.additional_emails ?? [],
    address: r.address, phone: r.phone, createdAt: r.created_at,
    paymentPortalName: r.payment_portal_name ?? null, paymentPortalUrl: r.payment_portal_url ?? null, billingNotes: r.billing_notes ?? null,
  }),
  job: (r: Row): Job => ({
    id: r.id, name: r.name, jobNumber: r.job_number, address: r.address, city: r.city, customer: r.customer, clientId: r.client_id ?? null, scheduleOfValues: r.schedule_of_values ?? [],
    contractCents: num(r.contract_cents), budgets: r.budgets ?? {}, archived: r.archived, createdAt: r.created_at,
  }),
  vendor: (r: Row): Vendor => ({ id: r.id, name: r.name, qboVendorId: r.qbo_vendor_id }),
  invoice: (r: Row): Invoice => ({
    id: r.id, vendorId: r.vendor_id, vendorName: r.vendor_name, invoiceNumber: r.invoice_number,
    invoiceDate: r.invoice_date, dueDate: r.due_date, shipTo: r.ship_to, jobId: r.job_id,
    suggestedJobId: r.suggested_job_id, costType: r.cost_type, lineItems: r.line_items ?? [],
    subtotalCents: num(r.subtotal_cents), taxCents: num(r.tax_cents), totalCents: num(r.total_cents),
    isCreditMemo: r.is_credit_memo, isFinanceCharge: r.is_finance_charge,
    discountPercent: numOrNull(r.discount_percent), discountDueDate: r.discount_due_date,
    status: r.status, approvals: r.approvals ?? [], fileName: r.file_name, fileMime: r.file_mime, filePath: r.file_path,
    source: r.source, extractionError: r.extraction_error, confirmedAt: r.confirmed_at,
    scheduledDate: r.scheduled_date, paidAt: r.paid_at, qboBillId: r.qbo_bill_id, createdAt: r.created_at,
    duplicateClearedAt: r.duplicate_cleared_at ?? null, duplicateClearedBy: r.duplicate_cleared_by ?? null,
  }),
  payment: (r: Row): ExpectedPayment => ({
    id: r.id, jobId: r.job_id, customer: r.customer, amountCents: num(r.amount_cents),
    expectedDate: r.expected_date, received: r.received, note: r.note, customerInvoiceId: r.customer_invoice_id ?? null,
  }),
  customerInvoice: (r: Row): CustomerInvoice => ({
    id: r.id, jobId: r.job_id, number: Number(r.number), status: r.status,
    billToName: r.bill_to_name, billToEmail: r.bill_to_email, billToAddress: r.bill_to_address,
    issueDate: r.issue_date, dueDate: r.due_date, poNumber: r.po_number, lineItems: r.line_items ?? [],
    taxCents: num(r.tax_cents), retentionPercent: Number(r.retention_percent ?? 0), notes: r.notes,
    publicToken: r.public_token, sentAt: r.sent_at, sentTo: r.sent_to, viewedAt: r.viewed_at,
    paidAt: r.paid_at, paidAmountCents: numOrNull(r.paid_amount_cents), voidedAt: r.voided_at, createdAt: r.created_at,
    onlinePaymentStatus: r.online_payment_status ?? null, onlinePaymentMethod: r.online_payment_method ?? null,
    onlinePaymentAt: r.online_payment_at ?? null, onlinePaymentError: r.online_payment_error ?? null,
    sentMethod: r.sent_method ?? null, viewCount: Number(r.view_count ?? 0), lastViewedAt: r.last_viewed_at ?? null,
    paidMethod: r.paid_method ?? null, paidBankTxnId: r.paid_bank_txn_id ?? null,
    clientPayDate: r.client_pay_date ?? null, clientPayReference: r.client_pay_reference ?? null, clientPayPlannedAt: r.client_pay_planned_at ?? null,
  }),
  estimate: (r: Row): Estimate => ({
    id: r.id, jobId: r.job_id, number: Number(r.number), name: r.name, status: r.status, rows: r.rows ?? [],
    paymentSchedule: r.payment_schedule ?? null, summary: r.summary, terms: r.terms, coverPage: !!r.cover_page,
    requireSignature: !!r.require_signature, expiresOn: r.expires_on ?? null, files: r.files ?? [], format: r.format ?? {}, amountCents: num(r.amount_cents),
    publicToken: r.public_token, sentAt: r.sent_at, sentTo: r.sent_to, viewedAt: r.viewed_at, acceptedAt: r.accepted_at,
    acceptedByName: r.accepted_by_name, declinedAt: r.declined_at, declineReason: r.decline_reason, createdAt: r.created_at,
  }),
  changeOrder: (r: Row): ChangeOrder => ({
    id: r.id, jobId: r.job_id, number: Number(r.number), status: r.status, title: r.title, description: r.description,
    lineItems: r.line_items ?? [], sovLines: r.sov_lines ?? [],
    amountCents: num(r.amount_cents), daysAdded: r.days_added ?? null, publicToken: r.public_token,
    sentAt: r.sent_at, sentTo: r.sent_to, viewedAt: r.viewed_at, approvedAt: r.approved_at, approvedByName: r.approved_by_name,
    declinedAt: r.declined_at, declineReason: r.decline_reason, createdAt: r.created_at,
  }),
  recurring: (r: Row): RecurringCost => ({
    id: r.id, name: r.name, category: r.category, amountCents: num(r.amount_cents),
    frequency: r.frequency, nextDate: r.next_date, active: r.active,
  }),
  connection: (r: Row): Connection => ({
    id: r.id, provider: r.provider, externalId: r.external_id, displayName: r.display_name,
    status: r.status, lastSyncedAt: r.last_synced_at, lastError: r.last_error,
  }),
  account: (r: Row): BankAccount => ({
    id: r.id, connectionId: r.connection_id, name: r.name, mask: r.mask, type: r.type, subtype: r.subtype,
    currentCents: numOrNull(r.current_cents), availableCents: numOrNull(r.available_cents),
    includeInCash: r.include_in_cash, updatedAt: r.updated_at,
  }),
  transaction: (r: Row): BankTransaction => ({
    id: r.id, accountId: r.account_id, date: r.date, name: r.name, amountCents: num(r.amount_cents), pending: r.pending,
  }),
};

// camelCase patch -> snake_case columns
const COLUMN: Record<string, string> = {
  name: "name", address: "address", city: "city", state: "state", phone: "phone",
  startingCashCents: "starting_cash_cents", minCashCents: "min_cash_cents", qboExpenseAccounts: "qbo_expense_accounts", logoPath: "logo_path",
  email: "email", showEmailOnDocuments: "show_email_on_documents", address2: "address2", zip: "zip",
  licenseNumber: "license_number", defaultInvoiceMemo: "default_invoice_memo",
  defaultPaymentTermsDays: "default_payment_terms_days", defaultRetentionPercent: "default_retention_percent", paymentPortalUrl: "payment_portal_url", paymentPortalLabel: "payment_portal_label", paymentInstructions: "payment_instructions", stripeAccountId: "stripe_account_id", stripeChargesEnabled: "stripe_charges_enabled", stripeDetailsSubmitted: "stripe_details_submitted",
  plaidOriginatorId: "plaid_originator_id", plaidOriginatorStatus: "plaid_originator_status",
  clientType: "client_type", paymentPortalName: "payment_portal_name", billingNotes: "billing_notes", additionalEmails: "additional_emails", clientId: "client_id", scheduleOfValues: "schedule_of_values",
  jobNumber: "job_number", customer: "customer", contractCents: "contract_cents", budgets: "budgets", archived: "archived",
  qboVendorId: "qbo_vendor_id",
  vendorId: "vendor_id", vendorName: "vendor_name", invoiceNumber: "invoice_number", invoiceDate: "invoice_date",
  dueDate: "due_date", shipTo: "ship_to", jobId: "job_id", suggestedJobId: "suggested_job_id", costType: "cost_type",
  lineItems: "line_items", subtotalCents: "subtotal_cents", taxCents: "tax_cents", totalCents: "total_cents",
  isCreditMemo: "is_credit_memo", isFinanceCharge: "is_finance_charge", discountPercent: "discount_percent",
  discountDueDate: "discount_due_date", status: "status", approvals: "approvals", fileName: "file_name",
  fileMime: "file_mime", filePath: "file_path", source: "source", extraction: "extraction",
  extractionError: "extraction_error", confirmedAt: "confirmed_at", confirmedBy: "confirmed_by",
  scheduledDate: "scheduled_date", duplicateClearedAt: "duplicate_cleared_at", duplicateClearedBy: "duplicate_cleared_by", paidAt: "paid_at", qboBillId: "qbo_bill_id",
  amountCents: "amount_cents", expectedDate: "expected_date", received: "received", note: "note",
  category: "category", frequency: "frequency", nextDate: "next_date", active: "active",
  customerInvoiceId: "customer_invoice_id",
  billToName: "bill_to_name", billToEmail: "bill_to_email", billToAddress: "bill_to_address",
  issueDate: "issue_date", poNumber: "po_number", retentionPercent: "retention_percent",
  publicToken: "public_token", sentAt: "sent_at", sentTo: "sent_to", viewedAt: "viewed_at",
  paidAmountCents: "paid_amount_cents", voidedAt: "voided_at", notes: "notes", sentMethod: "sent_method", paidMethod: "paid_method", paidBankTxnId: "paid_bank_txn_id", title: "title", description: "description", daysAdded: "days_added", sovLines: "sov_lines", rows: "rows", paymentSchedule: "payment_schedule", summary: "summary", terms: "terms", coverPage: "cover_page", requireSignature: "require_signature", expiresOn: "expires_on", files: "files", format: "format", acceptedAt: "accepted_at", acceptedByName: "accepted_by_name", approvedAt: "approved_at", approvedByName: "approved_by_name", declinedAt: "declined_at", declineReason: "decline_reason",
};

export function toColumns(patch: Record<string, unknown>): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    const col = COLUMN[k];
    if (!col) throw new Error(`Unknown field ${k}`);
    out[col] = v;
  }
  return out;
}

// Throws on a database error. Lists are never null without an error; maybeSingle() can be null.
function check(res: { data: unknown; error: { message: string } | null }): any {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export class SupabaseRepo implements Repo {
  readonly mode = "live" as const;
  /**
   * @param db      reads (and most writes) run as the signed-in user, so Row Level Security applies
   * @param companyId the company this user was verified to belong to
   * @param writer  invoices are written only by the server (service role), after the app has checked
   *                the user's role. Signed-in users cannot change invoices directly (0004_lock_invoice_writes.sql).
   */
  constructor(
    private db: SupabaseClient,
    readonly companyId: string,
    private writer: SupabaseClient = db,
  ) {}

  private from(table: string) {
    return this.db.from(table);
  }

  private writeInvoices() {
    return this.writer.from("invoices");
  }

  async getCompany() {
    return map.company(check(await this.from("companies").select("*").eq("id", this.companyId).single()));
  }
  async updateCompany(patch: CompanyPatch) {
    check(await this.from("companies").update(toColumns(patch)).eq("id", this.companyId));
  }
  async listMembers(): Promise<Member[]> {
    const rows = check(await this.from("company_members").select("*").eq("company_id", this.companyId));
    return rows.map((r: Row) => ({ userId: r.user_id, email: r.email, role: r.role }));
  }

  async listClients() {
    const rows = check(await this.from("clients").select("*").eq("company_id", this.companyId).order("name"));
    return (rows as Row[]).map(map.client);
  }
  async createClient(input: NewClient) {
    return map.client(
      check(await this.from("clients").insert({ ...toColumns(input), company_id: this.companyId }).select("*").single()),
    );
  }
  async updateClient(id: string, patch: Partial<NewClient>) {
    check(await this.from("clients").update(toColumns(patch)).eq("company_id", this.companyId).eq("id", id));
  }
  async listJobs() {
    const rows = check(await this.from("jobs").select("*").eq("company_id", this.companyId).order("created_at"));
    return rows.map(map.job);
  }
  async getJob(id: string) {
    const r = check(await this.from("jobs").select("*").eq("company_id", this.companyId).eq("id", id).maybeSingle());
    return r ? map.job(r) : null;
  }
  async createJob(input: NewJob) {
    const r = check(
      await this.from("jobs").insert({ ...toColumns(input), company_id: this.companyId }).select("*").single(),
    );
    return map.job(r);
  }
  async updateJob(id: string, patch: Partial<NewJob>) {
    check(await this.from("jobs").update(toColumns(patch)).eq("company_id", this.companyId).eq("id", id));
  }

  async listVendors() {
    const rows = check(await this.from("vendors").select("*").eq("company_id", this.companyId).order("name"));
    return rows.map(map.vendor);
  }
  async ensureVendor(name: string) {
    const clean = name.trim();
    const pattern = clean.replace(/[%_\\]/g, "\\$&"); // exact, case-insensitive match
    const existing = check(await this.from("vendors").select("*").eq("company_id", this.companyId).ilike("name", pattern));
    if (existing.length) return map.vendor(existing[0]);
    const res = await this.from("vendors").insert({ company_id: this.companyId, name: clean }).select("*").single();
    if (res.error) {
      // Another request created it at the same moment
      const again = check(await this.from("vendors").select("*").eq("company_id", this.companyId).ilike("name", pattern));
      if (again.length) return map.vendor(again[0]);
      throw new Error(res.error.message);
    }
    return map.vendor(res.data);
  }
  async updateVendor(id: string, patch: Partial<Omit<Vendor, "id">>) {
    check(await this.from("vendors").update(toColumns(patch)).eq("company_id", this.companyId).eq("id", id));
  }

  async listInvoices() {
    const rows = check(
      await this.from("invoices")
        .select("*")
        .eq("company_id", this.companyId)
        .order("created_at", { ascending: false })
        .limit(5000),
    );
    return rows.map(map.invoice);
  }
  async getInvoice(id: string) {
    const r = check(await this.from("invoices").select("*").eq("company_id", this.companyId).eq("id", id).maybeSingle());
    return r ? map.invoice(r) : null;
  }
  async createInvoice(input: NewInvoice) {
    const r = check(
      await this.writeInvoices().insert({ ...toColumns(input), company_id: this.companyId }).select("*").single(),
    );
    return map.invoice(r);
  }
  async updateInvoice(id: string, patch: NewInvoice & { extraction?: unknown }) {
    check(await this.writeInvoices().update(toColumns(patch)).eq("company_id", this.companyId).eq("id", id));
  }
  async deleteInvoice(id: string) {
    check(await this.writeInvoices().delete().eq("company_id", this.companyId).eq("id", id));
  }

  async uploadFile(fileName: string, mime: string, bytes: Uint8Array) {
    const path = `${this.companyId}/${crypto.randomUUID()}-${fileName.replace(/[^\w.\-]+/g, "_")}`;
    const { error } = await this.db.storage.from("invoices").upload(path, bytes, { contentType: mime, upsert: false });
    if (error) throw new Error(error.message);
    return path;
  }
  async downloadFile(path: string) {
    if (!path.startsWith(this.companyId + "/")) return null;
    const { data, error } = await this.db.storage.from("invoices").download(path);
    if (error || !data) return null;
    return { bytes: new Uint8Array(await data.arrayBuffer()), mime: data.type || "application/octet-stream" };
  }

  async listPayments() {
    const rows = check(
      await this.from("expected_payments").select("*").eq("company_id", this.companyId).order("expected_date"),
    );
    return rows.map(map.payment);
  }
  async createPayment(input: NewPayment) {
    check(await this.from("expected_payments").insert({ ...toColumns(input), company_id: this.companyId }));
  }
  async updatePayment(id: string, patch: Partial<NewPayment>) {
    check(await this.from("expected_payments").update(toColumns(patch)).eq("company_id", this.companyId).eq("id", id));
  }
  async deletePayment(id: string) {
    check(await this.from("expected_payments").delete().eq("company_id", this.companyId).eq("id", id));
  }

  async listRecurring() {
    const rows = check(await this.from("recurring_costs").select("*").eq("company_id", this.companyId).order("name"));
    return rows.map(map.recurring);
  }
  async createRecurring(input: NewRecurring) {
    check(await this.from("recurring_costs").insert({ ...toColumns(input), company_id: this.companyId }));
  }
  async updateRecurring(id: string, patch: Partial<NewRecurring>) {
    check(await this.from("recurring_costs").update(toColumns(patch)).eq("company_id", this.companyId).eq("id", id));
  }
  async deleteRecurring(id: string) {
    check(await this.from("recurring_costs").delete().eq("company_id", this.companyId).eq("id", id));
  }

  async getLayout(): Promise<DashboardLayout | null> {
    const r = check(
      await this.from("dashboard_layouts").select("layout").eq("company_id", this.companyId).maybeSingle(),
    );
    return (r?.layout as DashboardLayout) ?? null;
  }
  async saveLayout(layout: DashboardLayout | null) {
    if (layout === null) {
      check(await this.from("dashboard_layouts").delete().eq("company_id", this.companyId));
      return;
    }
    check(
      await this.from("dashboard_layouts").upsert({
        company_id: this.companyId,
        layout,
        updated_at: new Date().toISOString(),
      }),
    );
  }

  async listConnections() {
    const rows = check(await this.from("connections").select("*").eq("company_id", this.companyId).order("created_at"));
    return rows.map(map.connection);
  }
  async listBankAccounts() {
    const rows = check(await this.from("bank_accounts").select("*").eq("company_id", this.companyId).order("name"));
    return rows.map(map.account);
  }
  async setAccountIncluded(id: string, include: boolean) {
    check(
      await this.from("bank_accounts").update({ include_in_cash: include }).eq("company_id", this.companyId).eq("id", id),
    );
  }
  async listCustomerInvoices() {
    const rows = check(
      await this.from("customer_invoices").select("*").eq("company_id", this.companyId).order("number", { ascending: false }),
    );
    return rows.map(map.customerInvoice);
  }
  async getCustomerInvoice(id: string) {
    const r = check(
      await this.from("customer_invoices").select("*").eq("company_id", this.companyId).eq("id", id).maybeSingle(),
    );
    return r ? map.customerInvoice(r) : null;
  }
  async createCustomerInvoice(input: NewCustomerInvoice) {
    // Next number for this company; retry once if two people create one at the same moment
    for (let attempt = 0; attempt < 3; attempt++) {
      const last = check(
        await this.from("customer_invoices").select("number").eq("company_id", this.companyId).order("number", { ascending: false }).limit(1),
      );
      const number = (last[0]?.number ?? 0) + 1;
      const res = await this.from("customer_invoices")
        .insert({ ...toColumns(input), company_id: this.companyId, number })
        .select("*")
        .single();
      if (!res.error) return map.customerInvoice(res.data);
      if (!/duplicate key/i.test(res.error.message)) throw new Error(res.error.message);
    }
    throw new Error("Couldn't pick an invoice number. Try again.");
  }
  async updateCustomerInvoice(id: string, patch: Partial<NewCustomerInvoice> & CustomerInvoiceEvents) {
    check(
      await this.from("customer_invoices")
        .update({ ...toColumns(patch), updated_at: new Date().toISOString() })
        .eq("company_id", this.companyId)
        .eq("id", id),
    );
  }
  async deleteCustomerInvoice(id: string) {
    check(await this.from("customer_invoices").delete().eq("company_id", this.companyId).eq("id", id));
  }
  async getSubscription() {
    const r = check(await this.from("company_subscriptions").select("*").eq("company_id", this.companyId).maybeSingle());
    return r
      ? {
          plan: r.plan ?? null,
          status: r.status ?? null,
          currentPeriodEnd: r.current_period_end ?? null,
          trialEnd: r.trial_end ?? null,
          cancelAtPeriodEnd: !!r.cancel_at_period_end,
          hasCustomer: !!r.stripe_customer_id,
        }
      : null;
  }
  async listEstimates() {
    const rows = check(await this.from("estimates").select("*").eq("company_id", this.companyId).order("number", { ascending: false }));
    return (rows as Row[]).map(map.estimate);
  }
  async getEstimate(id: string) {
    const r = check(await this.from("estimates").select("*").eq("company_id", this.companyId).eq("id", id).maybeSingle());
    return r ? map.estimate(r) : null;
  }
  async createEstimate(input: NewEstimate) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const last = check(await this.from("estimates").select("number").eq("company_id", this.companyId).order("number", { ascending: false }).limit(1));
      const number = (last[0]?.number ?? 0) + 1;
      const res = await this.from("estimates").insert({ ...toColumns(input), company_id: this.companyId, number }).select("*").single();
      if (!res.error) return map.estimate(res.data);
      if (!/duplicate key/i.test(res.error.message)) throw new Error(res.error.message);
    }
    throw new Error("Couldn't pick an estimate number. Try again.");
  }
  async updateEstimate(id: string, patch: Partial<NewEstimate> & EstimateEvents) {
    check(await this.from("estimates").update({ ...toColumns(patch), updated_at: new Date().toISOString() }).eq("company_id", this.companyId).eq("id", id));
  }
  async deleteEstimate(id: string) {
    check(await this.from("estimates").delete().eq("company_id", this.companyId).eq("id", id));
  }
  async listChangeOrders() {
    const rows = check(await this.from("change_orders").select("*").eq("company_id", this.companyId).order("number", { ascending: false }));
    return (rows as Row[]).map(map.changeOrder);
  }
  async getChangeOrder(id: string) {
    const r = check(await this.from("change_orders").select("*").eq("company_id", this.companyId).eq("id", id).maybeSingle());
    return r ? map.changeOrder(r) : null;
  }
  async createChangeOrder(input: NewChangeOrder) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const last = check(await this.from("change_orders").select("number").eq("company_id", this.companyId).order("number", { ascending: false }).limit(1));
      const number = (last[0]?.number ?? 0) + 1;
      const res = await this.from("change_orders").insert({ ...toColumns(input), company_id: this.companyId, number }).select("*").single();
      if (!res.error) return map.changeOrder(res.data);
      if (!/duplicate key/i.test(res.error.message)) throw new Error(res.error.message);
    }
    throw new Error("Couldn't pick a change order number. Try again.");
  }
  async updateChangeOrder(id: string, patch: Partial<NewChangeOrder> & ChangeOrderEvents) {
    check(await this.from("change_orders").update({ ...toColumns(patch), updated_at: new Date().toISOString() }).eq("company_id", this.companyId).eq("id", id));
  }
  async deleteChangeOrder(id: string) {
    check(await this.from("change_orders").delete().eq("company_id", this.companyId).eq("id", id));
  }
  async upsertInvoicePayment(invoiceId: string, payment: Omit<NewPayment, "received">) {
    const existing = check(
      await this.from("expected_payments").select("id").eq("company_id", this.companyId).eq("customer_invoice_id", invoiceId).maybeSingle(),
    );
    const values = { ...toColumns({ ...payment, customerInvoiceId: invoiceId }), company_id: this.companyId };
    if (existing) check(await this.from("expected_payments").update(values).eq("id", existing.id));
    else check(await this.from("expected_payments").insert({ ...values, received: false }));
  }
  async setInvoicePaymentReceived(invoiceId: string, received: boolean) {
    check(
      await this.from("expected_payments").update({ received }).eq("company_id", this.companyId).eq("customer_invoice_id", invoiceId),
    );
  }
  async removeInvoicePayment(invoiceId: string) {
    check(await this.from("expected_payments").delete().eq("company_id", this.companyId).eq("customer_invoice_id", invoiceId));
  }
  async listInboundMessages(limit = 10) {
    const rows = check(
      await this.from("inbound_messages")
        .select("*")
        .eq("company_id", this.companyId)
        .order("received_at", { ascending: false })
        .limit(limit),
    );
    return rows.map((r: Row) => ({
      id: r.id,
      from: r.from_address,
      subject: r.subject,
      snippet: r.snippet,
      invoicesCreated: Number(r.invoices_created ?? 0),
      receivedAt: r.received_at,
    }));
  }
  async listBankTransactions(limit = 50) {
    const rows = check(
      await this.from("bank_transactions")
        .select("*")
        .eq("company_id", this.companyId)
        .order("date", { ascending: false })
        .limit(limit),
    );
    return rows.map(map.transaction);
  }
}
