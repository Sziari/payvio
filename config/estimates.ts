// Estimate defaults. Edit here to change what new estimates start with.
export const estimateConfig = {
  defaultMarkupPercent: 25,
  expiresAfterDays: 30,
  units: ["ea", "hr", "day", "ls", "sf", "lf", "sy", "cy", "ton", "gal"],
  maxFileBytes: 4 * 1024 * 1024, // per file; Vercel's upload limit
  maxFiles: 10,
  defaultTerms: `1. This estimate is based on the scope described above. Work not listed is excluded and will be priced as a change order.
2. Prices are valid until the expiration date shown.
3. Payment is due per the payment schedule. Late balances may be charged 1.5% per month.
4. Retention, if any, is released at completion and acceptance of the work.
5. Owner provides clear access to the work area. Delays caused by others may extend the schedule.`,
  defaultPaymentSchedule: [
    { description: "Deposit on signing", percent: 30 },
    { description: "Progress payment", percent: 40 },
    { description: "Final payment on completion", percent: 30 },
  ],
};
