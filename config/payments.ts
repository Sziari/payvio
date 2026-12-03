// Online payment settings (Stripe). Change here.
export const paymentsConfig = {
  /** On the client's invoice link: "Pay by bank with Plaid" (the GC signs in to their own bank on Plaid's screen). */
  payByBankWithPlaid: true,
  /** How Payvio sends the money from the company's Plaid Ledger to its bank: "same-day-ach" or "ach". */
  plaidPayoutNetwork: "same-day-ach" as "same-day-ach" | "ach",
  /** Bank transfer (ACH) is always offered: low fee, capped, best for big invoices. */
  acceptCards: true,
  /** Cards cost ~3%, so only offer them up to this amount (in cents). $10,000 here. */
  cardMaxCents: 1_000_000,
  /** Payvio's own fee per online payment, in percent of the amount. 0 = none. */
  platformFeePercent: 0,
  /** Business category Stripe uses for new accounts (1799 = special trade contractors). */
  merchantCategoryCode: "1799",
};

export const paymentMethodLabel = (m: string | null | undefined) =>
  m === "us_bank_account" ? "bank transfer" : m === "card" ? "card" : "online";
