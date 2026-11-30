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
export function emailSnippet(email: PostmarkInbound, max = 600): string | null {
  const text = (email.TextBody || email.StrippedTextReply || "").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : null;
}
