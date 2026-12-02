# Payvio roadmap

Status key: ✅ done · 🟡 in progress · ⬜ not started

## Now: Pilot with Advance Concrete

**Product (built)**
- ✅ Sign-up, company setup, team roles and invites
- ✅ Jobs with budgets by cost type; job cost reports; CSV/Excel export
- ✅ AP inbox: AI invoice reading, job matching, duplicate check, approvals
- ✅ Statements with several invoices split into one invoice each
- ✅ 13-week cash forecast with what-if dragging
- ✅ Dashboard with drag-and-drop widgets
- ✅ Bank connection (Plaid, test mode) and QuickBooks connection (built, keys needed)
- ✅ Email-in invoices with guided Gmail/Outlook forwarding setup
- ✅ Billing: create and send customer invoices (retention, PDF, client view link, sent/viewed/paid timeline); sent invoices feed the cash forecast
- ✅ Job workspace: job details on the left, Overview / Supplier bills (money out) / Customer invoices (money in) / Job details
- ✅ Clients: pick a client when adding a job, or add a new one (name, email, type, extra emails, address, phone); new invoices fill in from the client
- ✅ Progress billing invoices (schedule of values), PDF and client page in the owner's sample layout
- ✅ Schedule of values on each job; Prime contract page (projected income, paid / processing / unpaid, work completed)
- ✅ Client change orders: line items with markup, send for online approval, approved ones join the prime contract
- ✅ Estimates: line items with markup, groups and % fees; payment schedule; add-ons (project summary, terms, files, cover page, e-signature, expiry); client accepts online and it becomes the schedule of values
- ✅ Retention % per schedule-of-values line
- ✅ Executive dashboard (CFO / CEO views)
- 🟡 Online payments (Stripe Connect) and Payvio subscriptions: built, waiting on Stripe account and keys
- ✅ Settings: Profile, Business details with live invoice preview, company logo on invoices, invoice defaults (memo, payment terms, retention)
- ✅ "Get started" checklist for new customers
- ✅ Home page, sign-in / create account page, Privacy Policy, Terms of Service
- ✅ Security: company data walled off in the database; invoices changed only by the server after role checks

**Setup in progress**
- 🟡 Email-in: Postmark is holding the first test email (account in test mode; request approval)
- ⬜ Advance Concrete: add active jobs, set up forwarding from ap@advanceconcreteca.com
- ⬜ Legal pages: fill in legal business name, mailing address, contact email (`config/legal.ts`)
- ⬜ Clean up test data (sample jobs, 3 duplicate "Payvio" test companies)

**Before real customer data**
- ⬜ Plaid Production access (apply at dashboard.plaid.com)
- ⬜ Intuit production keys for QuickBooks (security questionnaire)
- ⬜ Get new keys for the ones pasted in chat: Plaid Sandbox secret, Postmark server token, and confirm the pasted Anthropic key was deleted
- ⬜ Supabase backups (Pro plan) and a separate test database
- ⬜ Experienced engineer reviews the app for a few hours
- ⬜ Lawyer reviews Privacy Policy and Terms

## Next: Paid launch

- ⬜ Own domain (for example payvio.com) for the website, sign-in emails and invoice addresses. Then switch POSTMARK_FROM_EMAIL to invoices@<domain> (one shared sender for every customer; replies go to each customer)
- ⬜ Send customer invoices by email from Payvio (Postmark sender + POSTMARK_SERVER_TOKEN / POSTMARK_FROM_EMAIL); until then, users send the link/PDF from their own email
- ⬜ Branded sign-up and password emails (custom email sender in Supabase)
- ⬜ Plan limits (what each plan includes) and locking the app when a subscription ends
- ⬜ Pricing page
- ⬜ Final dashboard design (owner to design)
- ⬜ Error alerts and uptime monitoring
- ⬜ Usage limits so AI reading costs can't run away
- ⬜ Account deletion and full data export
- ⬜ Vercel Pro (required for business use)
- ⬜ Company entity, business insurance (cyber liability), trademark check on "Payvio"

## Later: Grow

- ⬜ Estimates and change orders: PDF download, item library, AI estimating from uploaded plans (Plans tab), default terms in Settings

- ⬜ **Procore integration**
  - Connect a subcontractor's Procore login (OAuth); start as a private app, no Marketplace listing needed for the pilot
  - Import jobs: project name, number, address, contract value
  - Pull pay app / subcontractor invoice status so expected customer payments in the cash forecast fill in by themselves
  - Later: submit pay apps to Procore
  - First: create a Procore developer account (developers.procore.com) and check how a sub's login sees GC-owned projects
- ⬜ Pay apps (progress billing)
- ⬜ California preliminary notices and lien waivers
- ⬜ QuickBooks App Store listing
- ⬜ Procore App Marketplace listing
- ⬜ Security certification (SOC 2) for larger customers
