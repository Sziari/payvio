// Email-in helpers. Pure functions (no server-only imports) so they can be unit-tested.

export type PostmarkAddress = { Email: string; MailboxHash?: string };
export type PostmarkAttachment = { Name: string; Content: string; ContentType: string; ContentLength: number };
export type PostmarkInbound = {
  From?: string;
  Subject?: string;
  TextBody?: string;
  StrippedTextReply?: string;
  MailboxHash?: string; // the part after "+" in the address the email was sent to
  OriginalRecipient?: string; // the address Postmark actually received it at (set for forwarded mail)
  ToFull?: PostmarkAddress[];
  CcFull?: PostmarkAddress[];
  BccFull?: PostmarkAddress[];
  Attachments?: PostmarkAttachment[];
};

const SLUG = /^[a-z0-9-]{1,80}$/;

/** The "+code" part of an address: "abc+advance-concrete-k7q2x9@x.com" -> "advance-concrete-k7q2x9" */
export function plusPart(address: string | undefined | null): string | null {
  const m = /\+([^@\s]+)@/.exec(address ?? "");
  return m ? m[1].toLowerCase() : null;
}

/**
 * Which company an email is for.
 * Mail forwarded from a customer's own mailbox (ap@theircompany.com) keeps its original To: header,
 * so we also look at the address Postmark actually received it at.
 */
export function companySlugFromEmail(email: PostmarkInbound): string | null {
  const candidates = [
    email.MailboxHash,
    plusPart(email.OriginalRecipient),
    ...[...(email.ToFull ?? []), ...(email.CcFull ?? []), ...(email.BccFull ?? [])].map((a) => a.MailboxHash || plusPart(a.Email)),
  ];
  for (const c of candidates) {
    const s = (c ?? "").toLowerCase().trim();
    if (SLUG.test(s)) return s;
  }
  return null;
}

/** Each company's invoice email address, or null if email-in isn't set up. */
export function inboundAddress(
  slug: string,
  env: { address?: string | null; domain?: string | null } = {
    address: process.env.INBOUND_EMAIL_ADDRESS,
    domain: process.env.INBOUND_EMAIL_DOMAIN,
  },
): string | null {
  const base = env.address?.trim();
  if (base && base.includes("@")) {
    // Postmark's ready-made address, e.g. abc123@inbound.postmarkapp.com -> abc123+slug@inbound.postmarkapp.com
    const [local, domain] = base.split("@");
    return `${local}+${slug}@${domain}`;
  }
  const domain = env.domain?.trim();
  return domain ? `ap+${slug}@${domain}` : null;
}

/** Short plain-text preview of an email, for showing in the app (e.g. a forwarding confirmation code). */
export function emailSnippet(email: PostmarkInbound, max = 1200): string | null {
  const text = (email.TextBody || email.StrippedTextReply || "").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : null;
}

export type MailProvider = "google" | "microsoft" | "other";

/** Which email system a domain uses, from its MX (mail server) records. */
export function providerFromMx(hosts: string[]): MailProvider {
  const h = hosts.map((x) => x.toLowerCase().replace(/\.$/, ""));
  if (h.some((x) => x.endsWith("google.com") || x.endsWith("googlemail.com"))) return "google";
  if (h.some((x) => x.endsWith("outlook.com") || x.endsWith("protection.outlook.com") || x.endsWith("office365.us"))) {
    return "microsoft";
  }
  return "other";
}

/**
 * Gmail sends a confirmation email to a new forwarding address. Find its code (and Google's own link)
 * so the customer can finish setup without hunting for it.
 */
export function gmailForwardingConfirmation(m: { subject: string | null; snippet: string | null }) {
  const text = `${m.subject ?? ""} ${m.snippet ?? ""}`;
  if (!/forwarding confirmation|forward mail|automatically forward/i.test(text)) return null;
  const code = /confirmation code[:\s]*([0-9]{6,12})/i.exec(text)?.[1] ?? /\(#([0-9]{6,12})\)/.exec(text)?.[1] ?? null;
  // Only ever show links that go to Google's own settings site
  const link = /(https:\/\/(?:mail-settings|mail)\.google\.com\/[^\s"<>]+)/.exec(text)?.[1] ?? null;
  return code || link ? { code, link } : null;
}

/** The forwarding address a Gmail confirmation email was sent for, if it says. */
export function confirmationTargetAddress(snippet: string | null): string | null {
  const m = /forward mail to your email address\s+([^\s]+@[^\s]+?)\.?\s/i.exec(snippet ?? "");
  return m ? m[1].toLowerCase() : null;
}

export type EmailInHealth =
  | { kind: "ok" }
  | { kind: "nothing-yet" } // no email has ever arrived
  | { kind: "confirm"; code: string | null; link: string | null } // Gmail is waiting for someone to confirm forwarding
  | { kind: "quiet"; days: number; lastAt: string }; // emails used to arrive, then stopped

type HealthMessage = { subject: string | null; snippet: string | null; receivedAt: string };

/**
 * Is email-in actually working? Looks at the most recent emails (newest first).
 * - A Gmail confirmation for the CURRENT address with no real email after it = forwarding isn't on yet.
 *   (A confirmation for an older Payvio address is ignored: it can't be confirmed for the new one.)
 * - No real email for `quietDays` = forwarding may have been turned off or the address changed.
 */
export function emailInHealth(
  messages: HealthMessage[],
  currentAddress: string | null,
  now: Date,
  quietDays: number,
): EmailInHealth {
  if (messages.length === 0) return { kind: "nothing-yet" };
  const current = currentAddress?.toLowerCase() ?? null;

  // Newest confirmation that matches today's address (or doesn't say which address)
  const pending = messages.findIndex((m) => {
    if (!gmailForwardingConfirmation(m)) return false;
    const target = confirmationTargetAddress(m.snippet);
    return !target || !current || target === current;
  });
  const realIndex = messages.findIndex((m) => !gmailForwardingConfirmation(m));
  // A real email arriving after the confirmation means forwarding works
  if (pending !== -1 && (realIndex === -1 || realIndex > pending)) {
    const c = gmailForwardingConfirmation(messages.at(pending)!)!;
    return { kind: "confirm", code: c.code, link: c.link };
  }

  const lastReal = realIndex === -1 ? null : messages.at(realIndex)!;
  if (!lastReal) return { kind: "nothing-yet" };
  const days = Math.floor((now.getTime() - Date.parse(lastReal.receivedAt)) / 864e5);
  if (days >= quietDays) return { kind: "quiet", days, lastAt: lastReal.receivedAt };
  return { kind: "ok" };
}
