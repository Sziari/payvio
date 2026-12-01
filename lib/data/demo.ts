import "server-only";
import { buildSampleData } from "@/lib/data/sample";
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
import { addDays, todayISO } from "@/lib/dates";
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
  RecurringCost,
  Vendor,
} from "@/lib/types";

// Demo mode keeps everything in server memory. It resets when the server restarts.

export type DemoStore = {
  company: Company;
  jobs: Job[];
  clients: Client[];
  vendors: Vendor[];
  invoices: Invoice[];
  payments: ExpectedPayment[];
  recurring: RecurringCost[];
  layout: DashboardLayout | null;
  connections: Connection[];
  secrets: Map<string, { encrypted: string; cursor: string | null }>;
  accounts: (BankAccount & { plaidAccountId: string })[];
  transactions: (BankTransaction & { plaidTransactionId: string })[];
  files: Map<string, { bytes: Uint8Array; mime: string }>;
  customerInvoices: CustomerInvoice[];
  changeOrders: ChangeOrder[];
  estimates: Estimate[];
  profile: { fullName: string | null; phone: string | null };
};

export const DEMO_COMPANY_ID = "00000000-0000-4000-8000-000000000001";
export const DEMO_USER = { id: "00000000-0000-4000-8000-0000000000aa", email: "demo@payvio.app", role: "owner" as const };

const uid = () => crypto.randomUUID();

function createStore(): DemoStore {
  const s = buildSampleData();
  const vendors: Vendor[] = [];
  const invoices = s.invoices.map((inv) => {
    let v = vendors.find((x) => x.name.toLowerCase() === inv.vendorName?.toLowerCase());
    if (!v && inv.vendorName) {
      v = { id: uid(), name: inv.vendorName, qboVendorId: null };
      vendors.push(v);
    }
    return { ...inv, vendorId: v?.id ?? null };
  });
  // One client per distinct customer name on the sample jobs
  const clients: Client[] = [];
  const jobs = s.jobs.map((j) => {
    if (!j.customer) return j;
    let c = clients.find((x) => x.name === j.customer);
    if (!c) {
      c = { id: uid(), name: j.customer, email: null, clientType: "General contractor", additionalEmails: [], address: null, phone: null, createdAt: j.createdAt };
      clients.push(c);
    }
    return { ...j, clientId: c.id };
  });
  return {
    company: { ...s.company, id: DEMO_COMPANY_ID, inboundSlug: "advance-concrete" },
    jobs,
    clients,
    vendors,
    invoices,
    payments: s.payments,
    recurring: s.recurring,
    layout: null,
    connections: [],
    secrets: new Map(),
    accounts: [],
    // A client payment that arrived in the bank: matches invoice #2 (Summit), so Billing offers "Mark paid"
    transactions: [
      {
        id: "demo-txn-1", plaidTransactionId: "demo-txn-1", accountId: "demo-acct", date: addDays(todayISO(), -1),
        name: "SUMMIT GENERAL CONTRACTORS ACH PMT", amountCents: -7_065_000, pending: false,
      },
    ],
    files: new Map(),
    customerInvoices: sampleCustomerInvoices(),
    changeOrders: [],
    estimates: [],
    profile: { fullName: null, phone: null },
  };
}

function sampleCustomerInvoices(): CustomerInvoice[] {
  const t = (d: number) => addDays(todayISO(), d);
  const base = {
    billToAddress: null, poNumber: null, taxCents: 0, notes: "Thank you for your business.",
    sentTo: null, viewedAt: null, paidAt: null, paidAmountCents: null, voidedAt: null,
  };
  return [
    {
      ...base, id: "cinv-2", jobId: "job-vacaville", number: 2, status: "sent",
      billToName: "Summit General Contractors", billToEmail: "ap@summitgc.example",
      issueDate: t(-6), dueDate: t(24), poNumber: "SC-4471", retentionPercent: 10,
      lineItems: [
        { key: "sov-1", description: "Mobilization", scheduledValueCents: 1_200_000, amountCents: 1_200_000 },
        { key: "sov-2", description: "Foundations and footings", scheduledValueCents: 8_000_000, amountCents: 4_800_000 },
        { key: "sov-3", description: "Slab on grade, level 1", scheduledValueCents: 7_400_000, amountCents: 1_850_000 },
        { key: "sov-4", description: "Site flatwork and curbs", scheduledValueCents: 7_400_000, amountCents: 0 },
      ],
      publicToken: "demo-token-2", sentAt: new Date(Date.now() - 6 * 86_400_000).toISOString(), sentTo: "ap@summitgc.example",
      viewedAt: new Date(Date.now() - 5 * 86_400_000).toISOString(), createdAt: new Date(Date.now() - 7 * 86_400_000).toISOString(),
    },
    {
      ...base, id: "cinv-1", jobId: "job-dixon", number: 1, status: "paid",
      billToName: "Westbrook Builders", billToEmail: "billing@westbrook.example",
      issueDate: "2026-04-30", dueDate: "2026-05-30", retentionPercent: 5,
      lineItems: [
        { key: "sov-a", description: "Mobilization", scheduledValueCents: 1_500_000, amountCents: 1_500_000 },
        { key: "sov-b", description: "Warehouse slab, 3 pours", scheduledValueCents: 14_000_000, amountCents: 2_300_000 },
        { key: "sov-c", description: "Loading dock aprons", scheduledValueCents: 3_000_000, amountCents: 0 },
      ],
      publicToken: "demo-token-1", sentAt: "2026-04-30T16:10:00Z", sentTo: "billing@westbrook.example",
      viewedAt: "2026-05-01T15:02:00Z", paidAt: "2026-05-28", paidAmountCents: 3_610_000, createdAt: "2026-04-30T16:00:00Z",
    },
  ];
}

const g = globalThis as unknown as { __payvioDemo?: DemoStore };
export function demoStore(): DemoStore {
  if (!g.__payvioDemo) g.__payvioDemo = createStore();
  return g.__payvioDemo;
}

const clone = <T>(x: T): T => structuredClone(x);

export class DemoRepo implements Repo {
  readonly mode = "demo" as const;
  readonly companyId = DEMO_COMPANY_ID;
  private get s() {
    return demoStore();
  }

  async getCompany() { return clone(this.s.company); }
  async updateCompany(patch: CompanyPatch) { Object.assign(this.s.company, patch); }
  async listMembers() { return [{ userId: DEMO_USER.id, email: DEMO_USER.email, role: DEMO_USER.role }]; }

  async listClients() { return clone([...this.s.clients].sort((a, b) => a.name.localeCompare(b.name))); }
  async createClient(input: NewClient) {
    const c: Client = { ...input, id: uid(), createdAt: new Date().toISOString() };
    this.s.clients.push(c);
    return clone(c);
  }
  async updateClient(id: string, patch: Partial<NewClient>) {
    const c = this.s.clients.find((x) => x.id === id);
    if (c) Object.assign(c, patch);
  }
  async listJobs() { return clone(this.s.jobs); }
  async getJob(id: string) { return clone(this.s.jobs.find((j) => j.id === id) ?? null); }
  async createJob(input: NewJob) {
    const job: Job = { archived: false, ...input, id: uid(), createdAt: new Date().toISOString() };
    this.s.jobs.push(job);
    return clone(job);
  }
  async updateJob(id: string, patch: Partial<NewJob>) {
    const j = this.s.jobs.find((x) => x.id === id);
    if (j) Object.assign(j, patch);
  }

  async listVendors() { return clone(this.s.vendors).sort((a, b) => a.name.localeCompare(b.name)); }
  async ensureVendor(name: string) {
    const clean = name.trim();
    let v = this.s.vendors.find((x) => x.name.toLowerCase() === clean.toLowerCase());
    if (!v) {
      v = { id: uid(), name: clean, qboVendorId: null };
      this.s.vendors.push(v);
    }
    return clone(v);
  }
  async updateVendor(id: string, patch: Partial<Omit<Vendor, "id">>) {
    const v = this.s.vendors.find((x) => x.id === id);
    if (v) Object.assign(v, patch);
  }

  async listInvoices() {
    return clone(this.s.invoices).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getInvoice(id: string) { return clone(this.s.invoices.find((i) => i.id === id) ?? null); }
  async createInvoice(input: NewInvoice) {
    const inv: Invoice = {
      vendorId: null, vendorName: null, invoiceNumber: null, invoiceDate: null, dueDate: null, shipTo: null,
      jobId: null, suggestedJobId: null, costType: null, lineItems: [], subtotalCents: 0, taxCents: 0, totalCents: 0,
      isCreditMemo: false, isFinanceCharge: false, discountPercent: null, discountDueDate: null, status: "Received",
      approvals: [], fileName: null, fileMime: null, filePath: null, source: "upload", extractionError: null,
      confirmedAt: null, scheduledDate: null, paidAt: null, qboBillId: null,
      ...input,
      id: uid(),
      createdAt: new Date().toISOString(),
    };
    this.s.invoices.push(inv);
    return clone(inv);
  }
  async updateInvoice(id: string, patch: NewInvoice & { extraction?: unknown }) {
    const inv = this.s.invoices.find((x) => x.id === id);
    if (!inv) return;
    const { extraction: _ignored, ...rest } = patch;
    void _ignored;
    Object.assign(inv, rest);
  }
  async deleteInvoice(id: string) {
    this.s.invoices = this.s.invoices.filter((i) => i.id !== id);
  }

  async uploadFile(fileName: string, mime: string, bytes: Uint8Array) {
    const path = `${DEMO_COMPANY_ID}/${uid()}-${fileName.replace(/[^\w.\-]+/g, "_")}`;
    this.s.files.set(path, { bytes, mime });
    return path;
  }
  async downloadFile(path: string) { return this.s.files.get(path) ?? null; }

  async listPayments() { return clone(this.s.payments).sort((a, b) => a.expectedDate.localeCompare(b.expectedDate)); }
  async createPayment(input: NewPayment) { this.s.payments.push({ ...input, id: uid() }); }
  async updatePayment(id: string, patch: Partial<NewPayment>) {
    const p = this.s.payments.find((x) => x.id === id);
    if (p) Object.assign(p, patch);
  }
  async deletePayment(id: string) { this.s.payments = this.s.payments.filter((p) => p.id !== id); }

  async listRecurring() { return clone(this.s.recurring); }
  async createRecurring(input: NewRecurring) { this.s.recurring.push({ ...input, id: uid() }); }
  async updateRecurring(id: string, patch: Partial<NewRecurring>) {
    const r = this.s.recurring.find((x) => x.id === id);
    if (r) Object.assign(r, patch);
  }
  async deleteRecurring(id: string) { this.s.recurring = this.s.recurring.filter((r) => r.id !== id); }

  async getLayout() { return clone(this.s.layout); }
  async saveLayout(layout: DashboardLayout | null) { this.s.layout = clone(layout); }

  async listConnections() { return clone(this.s.connections); }
  async listBankAccounts() {
    return this.s.accounts.map(({ plaidAccountId: _p, ...a }) => { void _p; return clone(a); });
  }
  async setAccountIncluded(id: string, include: boolean) {
    const a = this.s.accounts.find((x) => x.id === id);
    if (a) a.includeInCash = include;
  }
  async listCustomerInvoices() {
    return clone(this.s.customerInvoices).sort((a, b) => b.number - a.number);
  }
  async getCustomerInvoice(id: string) {
    return clone(this.s.customerInvoices.find((i) => i.id === id) ?? null);
  }
  async createCustomerInvoice(input: NewCustomerInvoice) {
    const number = this.s.customerInvoices.reduce((m, i) => Math.max(m, i.number), 0) + 1;
    const inv: CustomerInvoice = {
      ...input, id: uid(), number, status: "draft", sentAt: null, sentTo: null, viewedAt: null,
      paidAt: null, paidAmountCents: null, voidedAt: null, createdAt: new Date().toISOString(),
    };
    this.s.customerInvoices.push(inv);
    return clone(inv);
  }
  async updateCustomerInvoice(id: string, patch: Partial<NewCustomerInvoice> & CustomerInvoiceEvents) {
    const inv = this.s.customerInvoices.find((i) => i.id === id);
    if (inv) Object.assign(inv, patch);
  }
  async deleteCustomerInvoice(id: string) {
    this.s.customerInvoices = this.s.customerInvoices.filter((i) => i.id !== id || i.status !== "draft");
  }
  async getSubscription() {
    return null;
  }
  async listEstimates() {
    return clone(this.s.estimates).sort((a, b) => b.number - a.number);
  }
  async getEstimate(id: string) {
    return clone(this.s.estimates.find((e) => e.id === id) ?? null);
  }
  async createEstimate(input: NewEstimate) {
    const number = this.s.estimates.reduce((m, e) => Math.max(m, e.number), 0) + 1;
    const est: Estimate = {
      ...input, id: uid(), number, status: "draft", sentAt: null, sentTo: null, viewedAt: null, acceptedAt: null,
      acceptedByName: null, declinedAt: null, declineReason: null, createdAt: new Date().toISOString(),
    };
    this.s.estimates.push(est);
    return clone(est);
  }
  async updateEstimate(id: string, patch: Partial<NewEstimate> & EstimateEvents) {
    const e = this.s.estimates.find((x) => x.id === id);
    if (e) Object.assign(e, patch);
  }
  async deleteEstimate(id: string) {
    this.s.estimates = this.s.estimates.filter((e) => e.id !== id || e.status !== "draft");
  }
  async listChangeOrders() {
    return clone(this.s.changeOrders).sort((a, b) => b.number - a.number);
  }
  async getChangeOrder(id: string) {
    return clone(this.s.changeOrders.find((c) => c.id === id) ?? null);
  }
  async createChangeOrder(input: NewChangeOrder) {
    const number = this.s.changeOrders.reduce((m, c) => Math.max(m, c.number), 0) + 1;
    const co: ChangeOrder = {
      ...input, id: uid(), number, status: "draft", sentAt: null, sentTo: null, viewedAt: null, approvedAt: null,
      approvedByName: null, declinedAt: null, declineReason: null, createdAt: new Date().toISOString(),
    };
    this.s.changeOrders.push(co);
    return clone(co);
  }
  async updateChangeOrder(id: string, patch: Partial<NewChangeOrder> & ChangeOrderEvents) {
    const co = this.s.changeOrders.find((c) => c.id === id);
    if (co) Object.assign(co, patch);
  }
  async deleteChangeOrder(id: string) {
    this.s.changeOrders = this.s.changeOrders.filter((c) => c.id !== id || c.status !== "draft");
  }
  async upsertInvoicePayment(invoiceId: string, payment: Omit<NewPayment, "received">) {
    const p = this.s.payments.find((x) => x.customerInvoiceId === invoiceId);
    if (p) Object.assign(p, payment);
    else this.s.payments.push({ ...payment, id: uid(), received: false, customerInvoiceId: invoiceId });
  }
  async setInvoicePaymentReceived(invoiceId: string, received: boolean) {
    const p = this.s.payments.find((x) => x.customerInvoiceId === invoiceId);
    if (p) p.received = received;
  }
  async removeInvoicePayment(invoiceId: string) {
    this.s.payments = this.s.payments.filter((p) => p.customerInvoiceId !== invoiceId);
  }
  async listInboundMessages() {
    return []; // email-in needs Supabase; nothing in demo mode
  }
  async listBankTransactions(limit = 50) {
    return this.s.transactions
      .map(({ plaidTransactionId: _p, ...t }) => { void _p; return clone(t); })
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit);
  }
}
