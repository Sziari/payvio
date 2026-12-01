import { NextResponse, type NextRequest } from "next/server";
import { handleStripeEvent, stripeConfigured, verifyWebhook } from "@/lib/payments/stripe";

export const dynamic = "force-dynamic";

// Stripe tells us when a client's payment starts, succeeds or fails. The signature proves it's really Stripe.
export async function POST(request: NextRequest) {
  if (!stripeConfigured()) return NextResponse.json({ error: "Online payments aren't set up" }, { status: 404 });
  const raw = await request.text();
  let event;
  try {
    event = verifyWebhook(raw, request.headers.get("stripe-signature"));
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  try {
    const result = await handleStripeEvent(event);
    return NextResponse.json({ received: true, result });
  } catch (e) {
    console.error("Stripe webhook failed", event.type, e instanceof Error ? e.message : e);
    // 500 makes Stripe retry later
    return NextResponse.json({ error: "Could not process" }, { status: 500 });
  }
}
