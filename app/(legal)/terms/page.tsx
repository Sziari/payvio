import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand";
import { legal } from "@/config/legal";
import { Contact } from "@/components/legal-contact";

export const metadata: Metadata = { title: `Terms of Service - ${brand.name}` };

const H = ({ children }: { children: React.ReactNode }) => <h2 className="pt-4 text-lg font-semibold">{children}</h2>;

export default function TermsPage() {
  const name = brand.name;
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Terms of Service</h1>
      <p>
        These terms are an agreement between {legal.companyLegalName} (&quot;{name}&quot;, &quot;we&quot;) and the
        business that creates a {name} account (&quot;Customer&quot;, &quot;you&quot;). By creating an account or
        using {name}, you agree to these terms on behalf of your business. If you have a signed order form with us, that
        order form controls where it differs from these terms.
      </p>

      <H>1. The service</H>
      <p>
        {name} is software for construction subcontractors to receive and review supplier invoices, track job costs
        against budgets, forecast cash, and connect to banks and QuickBooks Online. We may improve and change features
        over time. We will not materially reduce the core features you are paying for during a paid term.
      </p>

      <H>2. Accounts</H>
      <ul className="list-disc space-y-1 pl-6">
        <li>You must give accurate information and keep passwords secure. You are responsible for activity under your account and for the people you invite and the roles you give them.</li>
        <li>Tell us right away if you think your account has been accessed without permission.</li>
        <li>You must be at least 18 and authorized to bind your business.</li>
      </ul>

      <H>3. Your data</H>
      <p>
        You own the data you put into {name}, including invoices, jobs and financial information (&quot;Customer
        Data&quot;). You give us permission to store, process and display Customer Data only to provide and support the
        service for you, as described in our <Link href="/privacy" className="underline">Privacy Policy</Link>. We do not
        sell Customer Data. You are responsible for having the right to upload the data you provide.
      </p>
      <p>
        You can export your job invoice lists at any time. If your account ends, you may request an export within 30
        days, after which we may delete Customer Data.
      </p>

      <H>4. Automated reading and forecasts: please check them</H>
      <p>
        {name} uses automated tools, including artificial intelligence, to read invoices, suggest jobs and cost types,
        and project cash flow. <strong>These results can be wrong.</strong> {name} is designed so that a person reviews
        and confirms each invoice before it counts, and you are responsible for reviewing results before relying on them
        to pay suppliers, bill customers, or make financial decisions. Forecasts are estimates based on the information
        you enter. {name} is not accounting, tax, legal, lending or investment advice.
      </p>

      <H>5. Bank and QuickBooks connections</H>
      <p>
        Bank connections are provided through Plaid and QuickBooks connections through Intuit. Your use of those
        connections is also subject to their terms. {name} can read balances and transactions but cannot move money. We
        are not responsible for errors, delays or outages of third-party services, or for data they provide. You can
        disconnect at any time in Settings.
      </p>

      <H>6. Acceptable use</H>
      <p>You agree not to:</p>
      <ul className="list-disc space-y-1 pl-6">
        <li>access another customer&apos;s data, or try to get around security or access controls;</li>
        <li>upload malware, or content you do not have the right to share;</li>
        <li>overload, reverse engineer or copy the service, or use it to build a competing product;</li>
        <li>use the service for anything illegal or fraudulent.</li>
      </ul>
      <p>We may suspend access that threatens the security or operation of the service, and will tell you why when we can.</p>

      <H>7. Fees</H>
      <p>
        Fees, billing period and any free trial or pilot period are shown at sign-up or in your order form. Unless stated
        otherwise, fees are billed in advance, are non-refundable, and exclude taxes. We will give at least 30 days&apos;
        notice of price changes, which take effect at your next renewal. During a free pilot, the service is provided
        without charge and as described in section 10.
      </p>

      <H>8. Confidentiality and security</H>
      <p>
        Each party will protect the other&apos;s non-public information with reasonable care and use it only for this
        agreement. We use administrative, technical and physical safeguards designed to protect Customer Data, as
        described in our Privacy Policy.
      </p>

      <H>9. Ending the agreement</H>
      <p>
        You may stop using {name} and close your account at any time. We may end these terms with 30 days&apos; notice,
        or immediately if you materially breach them. Sections that by their nature should continue (such as data
        ownership, disclaimers, limits of liability and governing law) survive.
      </p>

      <H>10. Disclaimers</H>
      <p>
        Except as expressly stated in these terms, the service is provided &quot;as is&quot; and &quot;as
        available&quot;. To the extent the law allows, we disclaim all implied warranties, including merchantability,
        fitness for a particular purpose and non-infringement, and we do not promise the service will be uninterrupted or
        error-free.
      </p>

      <H>11. Limits of liability</H>
      <p>
        To the extent the law allows: neither party is liable for indirect, incidental, special, consequential or
        punitive damages, or lost profits or revenue; and each party&apos;s total liability under these terms is limited
        to the amounts you paid {name} in the 12 months before the claim (or $100 if you have not paid anything). These
        limits do not apply to your payment obligations, or to a party&apos;s fraud or willful misconduct.
      </p>

      <H>12. General</H>
      <ul className="list-disc space-y-1 pl-6">
        <li>These terms are governed by the laws of the State of {legal.governingState}, without regard to conflict-of-laws rules. Courts located in {legal.governingState} have exclusive jurisdiction.</li>
        <li>We may update these terms. For material changes we will notify account owners at least 30 days in advance; continuing to use {name} after that means you accept them.</li>
        <li>You may not assign these terms without our consent, except with a sale of your business. We may assign them with a sale of ours.</li>
        <li>These terms, the Privacy Policy and any order form are the entire agreement on this subject.</li>
      </ul>

      <H>13. Contact</H>
      <Contact />
    </>
  );
}
