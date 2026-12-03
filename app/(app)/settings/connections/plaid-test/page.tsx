import Link from "next/link";
import { redirect } from "next/navigation";
import { requireContext } from "@/lib/data/context";
import { invoiceTotals } from "@/lib/customer-invoices";
import { formatMoney } from "@/lib/money";
import { plaidConfigured, plaidIsSandbox } from "@/lib/integrations/plaid";
import { plaidPayoutReady } from "@/lib/payments/online";
import { Card, CardHeader, Notice, PageHeader } from "@/components/ui";
import { PlaidTestRunner } from "./runner";

export const dynamic = "force-dynamic";

// Test mode only: run a GC payment through Plaid's fake banks, start to finish.
export default async function PlaidTestPage() {
  const { repo, user } = await requireContext();
  if (!["owner", "office_manager"].includes(user.role) || !plaidConfigured() || !plaidIsSandbox()) redirect("/settings/connections");
  const [company, invoices] = await Promise.all([repo.getCompany(), repo.listCustomerInvoices()]);
  const payable = invoices
    .filter((i) => i.status === "sent" && i.onlinePaymentStatus !== "processing" && invoiceTotals(i).amountDueCents >= 50)
    .map((i) => ({ id: i.id, label: `Invoice ${i.number} - ${i.billToName ?? "client"} - ${formatMoney(invoiceTotals(i).amountDueCents)}` }));
  return (
    <div className="space-y-4">
      <PageHeader title="Test: pay by bank with Plaid" description="Fake banks and fake money (Plaid Sandbox). Nothing real moves." />
      <Card>
        <CardHeader
          title="Run a test payment"
          description="Pays one of your sent invoices the way a GC would, then moves it through every step: GC's bank → your Plaid Ledger → your bank. The invoice will show as paid afterwards."
        />
        <div className="p-4">
          {!plaidPayoutReady(company) ? (
            <Notice tone="accent">
              Turn on Plaid payouts first on <Link href="/settings/connections#plaid-pay" className="underline">Settings → Connections</Link>.
            </Notice>
          ) : payable.length === 0 ? (
            <Notice tone="accent">No sent invoices to test with. Send one from Billing first.</Notice>
          ) : (
            <PlaidTestRunner invoices={payable} />
          )}
        </div>
      </Card>
    </div>
  );
}
