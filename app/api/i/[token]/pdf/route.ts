import { NextResponse } from "next/server";
import { invoiceByToken } from "@/lib/data/public-invoice";
import { renderCustomerInvoicePdf } from "@/lib/invoices/customer-pdf";

// The client's PDF download from their view link. No sign-in; the long random token is the key.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await invoiceByToken(token);
  if (!found) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  const pdf = await renderCustomerInvoicePdf(found.invoice, found.company, found.job, found.previous);
  const name = `${found.company.name.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "Invoice"}-Invoice-${found.invoice.number}.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
