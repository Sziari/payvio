import "server-only";
import {
  ACHClass,
  Configuration,
  CountryCode,
  PlaidApi,
  PlaidEnvironments,
  Products,
  TransferLedgerSweepSimulateEventType,
  TransferNetwork,
  TransferType,
} from "plaid/legacy";
import { brand } from "@/config/brand";
import { toCents } from "@/lib/money";
import {
  applyTransactions,
  getSecret,
  listConnectionsFor,
  markConnection,
  saveConnection,
  updateSecret,
  upsertBankAccounts,
  type TransactionInput,
} from "./store";

// Plaid: connect a bank once with Plaid Link, then pull balances and transactions.
// We never see bank usernames or passwords; Plaid gives us an access token, stored encrypted.

type PlaidSecret = { accessToken: string };

export function plaidConfigured() {
  return !!process.env.PLAID_CLIENT_ID && !!process.env.PLAID_SECRET;
}

function client() {
  const env = process.env.PLAID_ENV === "production" ? "production" : "sandbox";
  return new PlaidApi(
    new Configuration({
      basePath: PlaidEnvironments[env],
      baseOptions: {
        headers: { "PLAID-CLIENT-ID": process.env.PLAID_CLIENT_ID!, "PLAID-SECRET": process.env.PLAID_SECRET! },
      },
    }),
  );
}

/** Short message from a Plaid API error */
export function plaidError(err: unknown): string {
  const data = (err as { response?: { data?: { error_code?: string; error_message?: string; display_message?: string } } })
    ?.response?.data;
  if (data?.error_code === "ITEM_LOGIN_REQUIRED") return "The bank needs you to sign in again. Press Reconnect.";
  return data?.display_message || data?.error_message || (err instanceof Error ? err.message : "Plaid request failed");
}

export async function createLinkToken(userId: string, accessTokenForUpdate?: string) {
  const res = await client().linkTokenCreate({
    user: { client_user_id: userId },
    client_name: brand.name,
    language: "en",
    country_codes: [CountryCode.Us],
    ...(accessTokenForUpdate
      ? { access_token: accessTokenForUpdate } // "update mode" to fix a broken login
      : { products: [Products.Transactions], transactions: { days_requested: 90 } }),
  });
  return res.data.link_token;
}

export async function exchangePublicToken(companyId: string, publicToken: string, institutionName: string | null) {
  const res = await client().itemPublicTokenExchange({ public_token: publicToken });
  const connectionId = await saveConnection(companyId, "plaid", res.data.item_id, institutionName, {
    accessToken: res.data.access_token,
  } satisfies PlaidSecret);
  await syncPlaidConnection(companyId, connectionId);
  return connectionId;
}

/** Pull balances and new transactions for one bank connection. */
export async function syncPlaidConnection(companyId: string, connectionId: string) {
  const { secret, cursor: startCursor } = await getSecret<PlaidSecret>(companyId, connectionId);
  const api = client();
  try {
    const accounts = await api.accountsGet({ access_token: secret.accessToken });
    await upsertBankAccounts(
      companyId,
      connectionId,
      accounts.data.accounts.map((a) => ({
        plaidAccountId: a.account_id,
        name: a.official_name || a.name,
        mask: a.mask ?? null,
        type: a.type ?? null,
        subtype: a.subtype ?? null,
        currentCents: toCents(a.balances.current ?? null),
        availableCents: toCents(a.balances.available ?? null),
      })),
    );

    let cursor = startCursor ?? undefined;
    const upsert: TransactionInput[] = [];
    const remove: string[] = [];
    for (let page = 0; page < 50; page++) {
      const r = await api.transactionsSync({ access_token: secret.accessToken, cursor, count: 500 });
      for (const t of [...r.data.added, ...r.data.modified]) {
        upsert.push({
          plaidTransactionId: t.transaction_id,
          plaidAccountId: t.account_id,
          date: t.date,
          name: (t.merchant_name || t.name || "Transaction").slice(0, 200),
          amountCents: toCents(t.amount) ?? 0,
          pending: t.pending,
        });
      }
      remove.push(...r.data.removed.map((t) => t.transaction_id));
      cursor = r.data.next_cursor;
      if (!r.data.has_more) break;
    }
    await applyTransactions(companyId, { upsert, remove });
    await updateSecret(companyId, connectionId, { cursor: cursor ?? null });
    await markConnection(companyId, connectionId, { status: "active", lastSyncedAt: new Date().toISOString(), lastError: null });
  } catch (err) {
    const code = (err as { response?: { data?: { error_code?: string } } })?.response?.data?.error_code;
    await markConnection(companyId, connectionId, {
      status: code === "ITEM_LOGIN_REQUIRED" ? "needs_reauth" : "error",
      lastError: plaidError(err),
    });
    throw new Error(plaidError(err));
  }
}

export async function syncAllPlaid(companyId: string) {
  const errors: string[] = [];
  for (const c of await listConnectionsFor(companyId, "plaid")) {
    try {
      await syncPlaidConnection(companyId, c.id);
    } catch (e) {
      errors.push(`${c.displayName ?? "Bank"}: ${e instanceof Error ? e.message : "sync failed"}`);
    }
  }
  return errors;
}

export async function removePlaidItem(companyId: string, connectionId: string) {
  try {
    const { secret } = await getSecret<PlaidSecret>(companyId, connectionId);
    await client().itemRemove({ access_token: secret.accessToken });
  } catch {
    // Already removed at Plaid; still delete our copy.
  }
}

export async function accessTokenFor(companyId: string, connectionId: string) {
  return (await getSecret<PlaidSecret>(companyId, connectionId)).secret.accessToken;
}

// ---------------------------------------------------------------------------------------------
// Getting paid by bank (Plaid Transfer for Platforms)
// Each company is a Plaid "originator". When a client (GC) pays from the invoice link:
//   1. the GC signs in to THEIR bank on Plaid's screen (nothing is saved, we never see account numbers)
//   2. Plaid pulls the money (ACH debit) into the COMPANY's Plaid Ledger, never Payvio's
//   3. once it's available, Payvio withdraws it from the company's Ledger to the company's bank
// Live money also needs each company's own Plaid keys (made with Plaid's partner API, production only).
// That part isn't built yet, so the payer functions below only run in Plaid Sandbox.

export function plaidIsSandbox() {
  return process.env.PLAID_ENV !== "production";
}

/** Plaid Sandbox's built-in approved test business (Plaid docs: Transfer > Testing in Sandbox). */
export const SANDBOX_TEST_ORIGINATOR = "111111111111111111111111";

function sandboxOnly() {
  if (!plaidIsSandbox()) throw new Error("Paying by bank with Plaid isn't switched on for live payments yet.");
}

/** Plaid's business check for the company: "approved", "under_review", "denied", "more_information_required"... */
export async function originatorStatus(originatorId: string): Promise<string> {
  const r = await client().transferOriginatorGet({ originator_client_id: originatorId });
  return r.data.originator.transfer_diligence_status;
}

/** A one-time Plaid Link session for the GC paying an invoice. Not tied to any Payvio user; nothing is saved. */
export async function createPayerLinkToken(invoiceId: string) {
  sandboxOnly();
  const res = await client().linkTokenCreate({
    user: { client_user_id: `payer-${invoiceId}-${Date.now()}` },
    client_name: brand.name,
    language: "en",
    country_codes: [CountryCode.Us],
    products: [Products.Transfer],
  });
  return res.data.link_token;
}

export type PayerDebitStart =
  | { ok: true; accessToken: string; accountId: string; authorizationId: string }
  | { ok: false; error: string };

/** Step 1 of a GC payment: swap Plaid's one-time token, then ask Plaid to approve the debit for the company. */
export async function authorizePayerDebit(input: {
  publicToken: string;
  accountId: string | null; // from Plaid Link; null = first checking/savings account
  originatorId: string;
  amountCents: number;
  payerName: string;
  payerEmail: string | null;
  ipAddress: string;
  userAgent: string;
}): Promise<PayerDebitStart> {
  sandboxOnly();
  const api = client();
  try {
    const { data } = await api.itemPublicTokenExchange({ public_token: input.publicToken });
    let accountId = input.accountId;
    if (!accountId) {
      const accts = await api.accountsGet({ access_token: data.access_token });
      accountId = accts.data.accounts.find((a) => a.type === "depository" && (a.subtype === "checking" || a.subtype === "savings"))?.account_id ?? null;
      if (!accountId) return { ok: false, error: "No checking or savings account was found at that bank." };
    }
    const auth = await api.transferAuthorizationCreate({
      access_token: data.access_token,
      account_id: accountId,
      originator_client_id: input.originatorId,
      type: TransferType.Debit,
      network: TransferNetwork.Ach,
      ach_class: ACHClass.Web,
      amount: (input.amountCents / 100).toFixed(2),
      user: { legal_name: input.payerName.slice(0, 100), ...(input.payerEmail ? { email_address: input.payerEmail } : {}) },
      device: { ip_address: input.ipAddress, user_agent: input.userAgent },
      user_present: true,
    });
    const a = auth.data.authorization;
    if (a.decision !== "approved") {
      return { ok: false, error: a.decision_rationale?.description || "Your bank couldn't approve this payment. Try another account or pay through your AP system." };
    }
    return { ok: true, accessToken: data.access_token, accountId, authorizationId: a.id };
  } catch (e) {
    return { ok: false, error: plaidError(e) };
  }
}

/** Step 2: create the ACH debit (money goes to the company's Plaid Ledger). Returns Plaid's transfer id. */
export async function createPayerDebit(start: { accessToken: string; accountId: string; authorizationId: string }, description: string, metadata: Record<string, string>) {
  sandboxOnly();
  const r = await client().transferCreate({
    access_token: start.accessToken,
    account_id: start.accountId,
    authorization_id: start.authorizationId,
    description: description.replace(/[^A-Za-z0-9 #-]/g, "").slice(0, 15) || "Invoice",
    metadata,
  });
  return r.data.transfer.id;
}

/** Where a GC payment stands: pending, posted, settled, funds_available, failed, cancelled, returned. */
export async function payerTransferStatus(transferId: string): Promise<{ status: string; amountCents: number; originatorId: string | null; failure: string | null }> {
  const t = (await client().transferGet({ transfer_id: transferId })).data.transfer;
  return { status: t.status, amountCents: toCents(Number(t.amount)) ?? 0, originatorId: t.originator_client_id ?? null, failure: t.failure_reason?.description ?? null };
}

/** Send money from the company's Plaid Ledger to the company's bank. Same idempotency key = never sent twice. */
export async function withdrawToCompanyBank(originatorId: string, amountCents: number, idempotencyKey: string, network: "same-day-ach" | "ach") {
  const r = await client().transferLedgerWithdraw({
    originator_client_id: originatorId,
    amount: (amountCents / 100).toFixed(2),
    network: network === "ach" ? TransferNetwork.Ach : TransferNetwork.SameDayAch,
    idempotency_key: idempotencyKey,
    description: "Payvio payout",
  });
  return { sweepId: r.data.sweep.id, status: r.data.sweep.status ?? "pending" };
}

/** Where a withdrawal to the company's bank stands: pending, posted, settled, failed, returned. */
export async function payoutStatus(sweepId: string): Promise<{ status: string; failure: string | null }> {
  const s = (await client().transferSweepGet({ sweep_id: sweepId })).data.sweep;
  return { status: s.status ?? "pending", failure: s.failure_reason?.description ?? null };
}

// ---- Plaid Sandbox test helpers (fake banks, no real money) ----

/** A fake GC bank login at Plaid's test bank (First Platypus Bank, user_good). */
export async function sandboxPayerPublicToken() {
  sandboxOnly();
  const r = await client().sandboxPublicTokenCreate({ institution_id: "ins_109508", initial_products: [Products.Transfer] });
  return r.data.public_token;
}

export async function sandboxSimulateTransfer(transferId: string, eventType: "posted" | "settled" | "failed" | "returned") {
  sandboxOnly();
  await client().sandboxTransferSimulate({ transfer_id: transferId, event_type: eventType });
}

/** Move the company's pending Ledger money to available (skips the real 2-5 day hold). */
export async function sandboxLedgerAvailable(originatorId: string) {
  sandboxOnly();
  await client().sandboxTransferLedgerSimulateAvailable({ originator_client_id: originatorId });
}

export async function sandboxSimulatePayout(sweepId: string, eventType: "posted" | "settled") {
  sandboxOnly();
  await client().sandboxTransferLedgerWithdrawSimulate({
    sweep_id: sweepId,
    event_type: eventType === "posted" ? TransferLedgerSweepSimulateEventType.Posted : TransferLedgerSweepSimulateEventType.Settled,
  });
}
