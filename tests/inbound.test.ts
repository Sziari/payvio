import { describe, expect, it } from "vitest";
import { companySlugFromEmail, emailSnippet, inboundAddress, plusPart } from "@/lib/inbound";

describe("invoice email addresses", () => {
  it("uses Postmark's ready-made address until Payvio has a domain", () => {
    expect(inboundAddress("advance-concrete-k7q2x9", { address: "abc123@inbound.postmarkapp.com" })).toBe(
      "abc123+advance-concrete-k7q2x9@inbound.postmarkapp.com",
    );
  });
  it("uses ap+code@domain once a domain is set", () => {
    expect(inboundAddress("acme-x2y3z4", { domain: "inbox.payvio.com" })).toBe("ap+acme-x2y3z4@inbox.payvio.com");
  });
  it("is null when email-in isn't set up", () => {
    expect(inboundAddress("acme", { address: "", domain: "" })).toBeNull();
  });
});

describe("which company an email is for", () => {
  it("reads the +code when a supplier sends straight to the address", () => {
    expect(companySlugFromEmail({ MailboxHash: "advance-concrete-k7q2x9" })).toBe("advance-concrete-k7q2x9");
  });
  it("finds the company on mail auto-forwarded from ap@advanceconcreteca.com", () => {
    // Forwarded mail keeps the original To:, so only OriginalRecipient has the Payvio address
    expect(
      companySlugFromEmail({
        MailboxHash: "",
        ToFull: [{ Email: "ap@advanceconcreteca.com", MailboxHash: "" }],
        OriginalRecipient: "abc123+advance-concrete-k7q2x9@inbound.postmarkapp.com",
      }),
    ).toBe("advance-concrete-k7q2x9");
  });
  it("finds it in Cc or Bcc too", () => {
    expect(companySlugFromEmail({ CcFull: [{ Email: "abc+acme-x2y3z4@inbound.postmarkapp.com" }] })).toBe("acme-x2y3z4");
  });
  it("ignores mail with no company code or a malformed one", () => {
    expect(companySlugFromEmail({ ToFull: [{ Email: "abc123@inbound.postmarkapp.com" }] })).toBeNull();
    expect(companySlugFromEmail({ MailboxHash: "drop table;" })).toBeNull();
    expect(plusPart("no-plus@example.com")).toBeNull();
  });
});

describe("email preview", () => {
  it("keeps a forwarding confirmation code visible", () => {
    const snippet = emailSnippet({
      TextBody: "Confirmation code: 482910\n\nap@advanceconcreteca.com has requested to automatically forward mail...",
    });
    expect(snippet).toContain("482910");
  });
});

import { gmailForwardingConfirmation, providerFromMx } from "@/lib/inbound";

describe("email provider detection", () => {
  it("spots Google Workspace and Microsoft 365", () => {
    expect(providerFromMx(["aspmx.l.google.com.", "alt1.aspmx.l.google.com"])).toBe("google");
    expect(providerFromMx(["advanceconcreteca-com.mail.protection.outlook.com"])).toBe("microsoft");
    expect(providerFromMx(["mx1.someisp.net"])).toBe("other");
  });
});

describe("Gmail forwarding confirmation", () => {
  it("pulls out the code and Google's link", () => {
    const r = gmailForwardingConfirmation({
      subject: "(#482910337) Gmail Forwarding Confirmation - Receive Mail from ap@advanceconcreteca.com",
      snippet:
        "ap@advanceconcreteca.com has requested to automatically forward mail to your email address. Confirmation code: 482910337 To allow, click https://mail-settings.google.com/mail/vf-abc123 If you click the link and it appears to be broken...",
    });
    expect(r?.code).toBe("482910337");
    expect(r?.link).toBe("https://mail-settings.google.com/mail/vf-abc123");
  });
  it("never shows a link to another site", () => {
    const r = gmailForwardingConfirmation({
      subject: "Gmail Forwarding Confirmation",
      snippet: "Confirmation code: 12345678 click https://evil.example.com/google.com/x",
    });
    expect(r?.code).toBe("12345678");
    expect(r?.link).toBeNull();
  });
  it("ignores ordinary emails", () => {
    expect(gmailForwardingConfirmation({ subject: "Invoice 4410", snippet: "Please find attached" })).toBeNull();
  });
});
