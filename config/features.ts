export const features = {
  emailInbox: true, // pull invoices from a forwarding email address
  bankFeed: true, // Plaid bank connection (needs Plaid keys - see docs/SETUP.md)
  quickbooksSync: true, // QuickBooks Online connection (needs Intuit keys)
  quickbooksComingSoon: true, // show QuickBooks as "Coming soon" everywhere until Intuit approves the production app; set false to go live
  payApps: false,
  lienNotices: false,
  darkMode: true,
  jobBudgets: false, // "Budget by cost type" section on the job form (turn on to set budgets per job)
};
