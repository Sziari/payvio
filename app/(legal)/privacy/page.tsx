import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { legal } from "@/config/legal";
import { Contact } from "@/components/legal-contact";

export const metadata: Metadata = { title: `Privacy Policy - ${brand.name}` };

const H = ({ children }: { children: React.ReactNode }) => <h2 className="pt-4 text-lg font-semibold">{children}</h2>;

export default function PrivacyPage() {
  const name = brand.name;
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Privacy Policy</h1>
      <p>
        {name} is cash-flow and job cost software for construction subcontractors. This policy explains what
        information {name} collects, how we use it, who we share it with, and the choices you have. In this policy,
        &quot;{name}&quot;, &quot;we&quot; and &quot;us&quot; mean {legal.companyLegalName}. &quot;You&quot; means a
        business that uses {name} (a &quot;customer&quot;) and the people that business invites to use it.
      </p>

      <H>1. Information we collect</H>
      <p><strong>Account information.</strong> Name, work email address, password (stored only as a secure hash by our authentication provider), company name, address and phone number, and each user&apos;s role.</p>
      <p><strong>Business data you add.</strong> Jobs (names, numbers, site addresses, customers, contract amounts and budgets), supplier invoices and credit memos you upload or email in (including the original files), suppliers, expected customer payments, recurring costs such as payroll totals, loans and leases, and dashboard settings.</p>
      <p>
        <strong>Bank information, if you connect a bank.</strong> We use Plaid Inc. (&quot;Plaid&quot;) to connect to
        your bank. You sign in to your bank on Plaid&apos;s screen; we never see or store your bank username or
        password. With your permission, Plaid gives us account names, the last four digits of account numbers, account
        types, balances and transactions. Plaid&apos;s handling of your information is described in the{" "}
        <a className="underline" href="https://plaid.com/legal/#end-user-privacy-policy" target="_blank" rel="noreferrer">
          Plaid End User Privacy Policy
        </a>
        . We do not collect full account numbers or card numbers, and {name} cannot move money.
      </p>
      <p><strong>QuickBooks information, if you connect QuickBooks Online.</strong> With your permission through Intuit&apos;s sign-in, we read your QuickBooks company name, supplier list and expense accounts, and we add bills and vendor credits that you choose to send. We do not delete or edit existing QuickBooks records.</p>
      <p><strong>Usage and technical information.</strong> Log data such as IP address, browser type, pages visited, error reports and timestamps, used to run, secure and fix the service. We use only the cookies needed to keep you signed in and remember settings such as light or dark mode. We do not use advertising cookies.</p>

      <H>2. How we use information</H>
      <ul className="list-disc space-y-1 pl-6">
        <li>To provide {name}: reading invoices, matching them to jobs, job cost reports, the cash forecast, approvals, exports, and syncing with your bank and QuickBooks.</li>
        <li>To keep the service secure, prevent fraud and abuse, and fix problems.</li>
        <li>To communicate with you about your account, security, support and changes to the service.</li>
        <li>To improve {name}, using aggregated or de-identified information that does not identify you or your company.</li>
        <li>To comply with law and enforce our Terms of Service.</li>
      </ul>
      <p><strong>We do not sell your information, and we do not share it for advertising.</strong></p>

      <H>3. Automated invoice reading</H>
      <p>
        When you upload or email an invoice, the document is sent to our AI provider, Anthropic, to read the supplier,
        invoice number, dates, line items, tax and total, and to suggest a job and cost type. The AI provider processes
        documents only to return results to us. Every AI-read value is shown to a person next to the original document
        and only counts in {name} after a person confirms it.
      </p>

      <H>4. Who we share information with</H>
      <p>We share information only with service providers that help us run {name}, under contracts that limit their use of it, and only as needed:</p>
      <ul className="list-disc space-y-1 pl-6">
        <li><strong>Supabase</strong>: database, sign-in and file storage</li>
        <li><strong>Vercel</strong>: website hosting</li>
        <li><strong>Anthropic</strong>: AI invoice reading</li>
        <li><strong>Plaid</strong>: bank connections (only if you connect a bank)</li>
        <li><strong>Intuit</strong>: QuickBooks Online (only if you connect QuickBooks)</li>
        <li><strong>Email providers</strong>: sending account emails and receiving emailed invoices</li>
      </ul>
      <p>
        Within a customer account, information is visible to the users that customer invites, according to their
        roles. We may also disclose information if required by law or legal process, to protect the rights and safety of
        our users or the public, or as part of a merger or sale of our business, in which case this policy will continue
        to apply.
      </p>

      <H>5. How we protect information</H>
      <ul className="list-disc space-y-1 pl-6">
        <li>All traffic is encrypted in transit (HTTPS/TLS), and stored data is encrypted at rest by our hosting providers.</li>
        <li>Bank and QuickBooks access tokens are additionally encrypted (AES-256) and can be read only by our servers, never from a browser.</li>
        <li>Each customer&apos;s data is separated by database-level access rules, so one company can never see another&apos;s data.</li>
        <li>Uploaded invoice files are stored privately and can be opened only by signed-in users of the same company.</li>
        <li>Access by our staff is limited to what is needed to support you.</li>
      </ul>
      <p>No system is perfectly secure. If we learn of a breach that affects your information, we will notify you as required by law.</p>

      <H>6. How long we keep information</H>
      <p>
        We keep your information while your account is active. If you close your account or ask us to delete your
        data, we delete it within 30 days, except where we must keep certain records for legal, tax or security reasons,
        and except for backup copies, which are overwritten on a regular cycle. Disconnecting a bank or QuickBooks in
        Settings revokes our access and removes the stored access token.
      </p>

      <H>7. Your choices and rights</H>
      <ul className="list-disc space-y-1 pl-6">
        <li>You can view and edit your company&apos;s data in {name}, and export job invoice lists to CSV or Excel.</li>
        <li>You can disconnect your bank or QuickBooks at any time in Settings → Connections.</li>
        <li>You can ask us for a copy of your information, or to correct or delete it, by contacting us below.</li>
        <li>
          <strong>California residents</strong> have the right under the California Consumer Privacy Act to know what
          personal information we collect and how we use it, to request deletion or correction, and not to be
          discriminated against for using these rights. We do not sell or share personal information as those terms are
          defined in that law. To make a request, contact us below; we will verify your request before acting on it.
        </li>
      </ul>

      <H>8. Children</H>
      <p>{name} is a business tool and is not directed to children under 16. We do not knowingly collect information from them.</p>

      <H>9. Changes to this policy</H>
      <p>We may update this policy. If we make material changes, we will tell account owners by email or in the app before they take effect. The date at the top shows when it last changed.</p>

      <H>10. Contact us</H>
      <Contact />
    </>
  );
}
