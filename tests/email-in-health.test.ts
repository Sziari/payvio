import { describe, expect, it } from "vitest";
import { confirmationTargetAddress, emailInHealth } from "@/lib/inbound";

const NEW = "361e83d5720f0f33fd239731c321de67+advance-concrete-inc-3pnfph@inbound.postmarkapp.com";
const OLD = "91fb56e4149ac218438b459fc2694c2b+advance-concrete-inc-3pnfph@inbound.postmarkapp.com";

const confirmation = (address: string, receivedAt: string) => ({
  subject: "(advanceconcreteca.com Forwarding Confirmation - Receive Mail from ap@advanceconcreteca.com",
  snippet: `ap@advanceconcreteca.com has requested to automatically forward mail to your email address ${address}. To allow ap@advanceconcreteca.com to automatically forward mail to your address, please click the link below to confirm the request: https://mail-settings.google.com/mail/vf-%5BABC%5D-XYZ If you click the link...`,
  receivedAt,
});
const invoiceEmail = (receivedAt: string) => ({
  subject: "Invoice 1001 from Test Supply Co.",
  snippet: "Invoice attached.",
  receivedAt,
});
const now = new Date("2026-12-04T19:00:00Z");

describe("email-in health", () => {
  it("reads which address a Gmail confirmation is for", () => {
    expect(confirmationTargetAddress(confirmation(NEW, "x").snippet)).toBe(NEW);
  });

  it("warns when Gmail is still waiting for confirmation (what happened Dec 3)", () => {
    // newest first: two confirmations for the new address, then an older test invoice and an old-address confirmation
    const messages = [
      confirmation(NEW, "2026-12-03T20:09:04Z"),
      confirmation(NEW, "2026-12-03T20:07:52Z"),
      invoiceEmail("2026-12-03T19:43:50Z"),
      confirmation(OLD, "2026-12-01T17:17:26Z"),
    ];
    const h = emailInHealth(messages, NEW, now, 7);
    expect(h.kind).toBe("confirm");
    expect(h.kind === "confirm" && h.link?.startsWith("https://mail-settings.google.com/")).toBe(true);
  });

  it("clears the warning once a real email arrives after the confirmation", () => {
    const messages = [invoiceEmail("2026-12-04T18:00:00Z"), confirmation(NEW, "2026-12-03T20:09:04Z")];
    expect(emailInHealth(messages, NEW, now, 7).kind).toBe("ok");
  });

  it("ignores a confirmation for an old Payvio address", () => {
    const messages = [confirmation(OLD, "2026-12-03T20:00:00Z"), invoiceEmail("2026-12-02T18:00:00Z")];
    expect(emailInHealth(messages, NEW, now, 7).kind).toBe("ok");
  });

  it("warns when emails stop arriving", () => {
    const h = emailInHealth([invoiceEmail("2026-11-20T18:00:00Z")], NEW, now, 7);
    expect(h).toMatchObject({ kind: "quiet", days: 14 });
  });

  it("stays quiet before anything is set up", () => {
    expect(emailInHealth([], NEW, now, 7).kind).toBe("nothing-yet");
  });
});
