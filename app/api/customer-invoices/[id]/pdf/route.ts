import { NextResponse } from "next/server";
import { loadContext } from "@/lib/data/context";
import { renderCustomerInvoicePdf } from "@/lib/invoices/customer-pdf";

// PDF of a customer invoice, for signed-in members of the company.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await loadContext();
  if (!ctx.repo) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const inv = await ctx.repo.getCustomerInvoice(id);
  if (!inv) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  const [company, job] = await Promise.all([ctx.repo.getCompany(), inv.jobId ? ctx.repo.getJob(inv.jobId) : null]);
  const pdf = await renderCustomerInvoicePdf(inv, company, job);
  const download = new URL(request.url).searchParams.has("download");
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="Invoice-${inv.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
