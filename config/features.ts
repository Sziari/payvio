export const features = {
  emailInbox: true, // pull invoices from a forwarding email address
  bankFeed: true, // Plaid bank connection (needs Plaid keys - see docs/SETUP.md)
  quickbooksSync: true, // QuickBooks Online connection (needs Intuit keys)
  quickbooksComingSoon: true, // show QuickBooks as "Coming soon" (no connect button, not in Get started). Set false to turn it on.
  procoreComingSoon: true, // show a Procore card marked "Coming soon" on Settings > Connections. Set false to hide it.
  payApps: false,
  lienNotices: false,
  darkMode: true,
  jobBudgets: false, // "Budget by cost type" section on the job form (turn on to set budgets per job)
};
