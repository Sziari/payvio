import "server-only";

// Outgoing email. Two services are supported; the first one that is set up is used:
//   1. Resend:   RESEND_API_KEY   + EMAIL_FROM (an address on a domain verified in Resend, e.g. invoices@paypayvio.com)
//   2. Postmark: POSTMARK_SERVER_TOKEN + POSTMARK_FROM_EMAIL (a Postmark "Sender Signature")
// Until one is set, the app falls back to giving the user a link and PDF to send from their own email.

type Provider = "resend" | "postmark";

function env(name: string) {
  return process.env[name]?.trim() || "";
}

function activeProvider(): Provider | null {
  if (env("RESEND_API_KEY") && (env("EMAIL_FROM") || env("POSTMARK_FROM_EMAIL"))) return "resend";
  if (env("POSTMARK_SERVER_TOKEN") && env("POSTMARK_FROM_EMAIL")) return "postmark";
  return null;
}

export function emailSendingConfigured() {
  return activeProvider() !== null;
}

export type OutgoingEmail = {
  to: string;
  fromName: string; // shown as "<fromName> via Payvio"
  replyTo?: string | null;
  subject: string;
  text: string;
  html: string;
  attachments?: { name: string; contentType: string; bytes: Uint8Array }[];
};

export async function sendEmail(email: OutgoingEmail): Promise<void> {
  const provider = activeProvider();
  if (!provider) throw new Error("Email sending isn't set up yet.");

  const fromName = email.fromName.replace(/["<>\r\n]/g, "").slice(0, 80);
  const subject = email.subject.replace(/[\r\n]/g, " ").slice(0, 200);
  const attachments = email.attachments ?? [];

  let res: Response;
  try {
    if (provider === "resend") {
      const fromAddress = env("EMAIL_FROM") || env("POSTMARK_FROM_EMAIL");
      res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env("RESEND_API_KEY")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: `"${fromName} via Payvio" <${fromAddress}>`,
          to: [email.to],
          reply_to: email.replyTo || undefined,
          subject,
          text: email.text,
          html: email.html,
          attachments: attachments.map((a) => ({
            filename: a.name,
            content: Buffer.from(a.bytes).toString("base64"),
            content_type: a.contentType,
          })),
        }),
      });
    } else {
      res = await fetch("https://api.postmarkapp.com/email", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-Postmark-Server-Token": env("POSTMARK_SERVER_TOKEN"),
        },
        body: JSON.stringify({
          From: `"${fromName} via Payvio" <${env("POSTMARK_FROM_EMAIL")}>`,
          To: email.to,
          ReplyTo: email.replyTo || undefined,
          Subject: subject,
          TextBody: email.text,
          HtmlBody: email.html,
          MessageStream: "outbound",
          Attachments: attachments.map((a) => ({
            Name: a.name,
            ContentType: a.contentType,
            Content: Buffer.from(a.bytes).toString("base64"),
          })),
        }),
      });
    }
  } catch {
    throw new Error("Couldn't reach the email service. Please try again in a minute.");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    // Resend uses "message", Postmark uses "Message"
    const detail = body?.message ?? body?.Message;
    throw new Error(detail ? `Email not sent: ${detail}` : `Email not sent (error ${res.status}).`);
  }
}

export function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}
