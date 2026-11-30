import { NextResponse } from "next/server";
import { loadContext } from "@/lib/data/context";
import { gmailForwardingConfirmation } from "@/lib/inbound";

export const dynamic = "force-dynamic";

// Polled by the email setup page: has anything arrived yet, and is there a Gmail confirmation code?
export async function GET() {
  const ctx = await loadContext();
  if (!ctx.repo) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const messages = await ctx.repo.listInboundMessages(10);
  const confirmation = messages.map((m) => gmailForwardingConfirmation(m)).find(Boolean) ?? null;
  return NextResponse.json({
    received: messages.length,
    invoices: messages.reduce((s, m) => s + m.invoicesCreated, 0),
    latest: messages[0] ? { subject: messages[0].subject, from: messages[0].from, at: messages[0].receivedAt } : null,
    confirmation,
  });
}
