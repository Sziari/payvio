import "server-only";

// Outgoing email through Postmark. Needs POSTMARK_SERVER_TOKEN and a verified sender address
// (POSTMARK_FROM_EMAIL, a Postmark "Sender Signature"). Until those are set, the app falls back
// to giving the user a link and PDF to send from their own email.

export function emailSendingConfigured() {
  return (
    !!process.env.POSTMARK_SERVER_TOKEN?.trim() &&
    !!process.env.POSTMARK_FROM_EMAIL?.trim()
  );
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
  if (!emailSendingConfigured())
    throw new Error("Email sending isn't set up yet.");
  const fromName = email.fromName.replace(/["<>\r\n]/g, "").slice(0, 80);
  let res: Response;
  try {
    res = await fetch("https://api.postmarkapp.com/email", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Postmark-Server-Token": process.env.POSTMARK_SERVER_TOKEN!.trim(),
      },
      body: JSON.stringify({
        From: `"${fromName} via Payvio" <${process.env.POSTMARK_FROM_EMAIL!.trim()}>`,
        To: email.to,
        ReplyTo: email.replyTo || undefined,
        Subject: email.subject.replace(/[\r\n]/g, " ").slice(0, 200),
        TextBody: email.text,
        HtmlBody: email.html,
        MessageStream: "outbound",
        Attachments: (email.attachments ?? []).map((a) => ({
          Name: a.name,
          ContentType: a.contentType,
          Content: Buffer.from(a.bytes).toString("base64"),
        })),
      }),
    });
  } catch {
    throw new Error(
      "Couldn't reach the email service. Please try again in a minute.",
    );
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      body?.Message
        ? `Email not sent: ${body.Message}`
        : `Email not sent (error ${res.status}).`,
    );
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
