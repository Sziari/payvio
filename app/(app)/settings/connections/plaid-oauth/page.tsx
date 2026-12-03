import { PageHeader } from "@/components/ui";
import { PlaidOAuthReturn } from "./return-client";

// Big banks (Chase, Wells Fargo, Bank of America...) have the person sign in on the bank's own site,
// then send them back here. This page reopens Plaid to finish connecting.
// Its full https address must be listed in the Plaid Dashboard under "Allowed redirect URIs"
// and saved as PLAID_REDIRECT_URI.
export default function PlaidOAuthPage() {
  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="Finishing your bank connection" />
      <PlaidOAuthReturn />
    </div>
  );
}
