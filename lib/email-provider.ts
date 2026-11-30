import "server-only";
import { resolveMx } from "node:dns/promises";
import { providerFromMx, type MailProvider } from "@/lib/inbound";

const FREE_GOOGLE = new Set(["gmail.com", "googlemail.com"]);
const FREE_MICROSOFT = new Set(["outlook.com", "hotmail.com", "live.com", "msn.com"]);

/** Gmail, Outlook or other, for an email address. Never throws; gives up after 3 seconds. */
export async function detectMailProvider(email: string | null): Promise<MailProvider> {
  const domain = email?.split("@")[1]?.toLowerCase().trim();
  if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return "other";
  if (FREE_GOOGLE.has(domain)) return "google";
  if (FREE_MICROSOFT.has(domain)) return "microsoft";
  try {
    const records = await Promise.race([
      resolveMx(domain),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000)),
    ]);
    return providerFromMx(records.map((r) => r.exchange));
  } catch {
    return "other";
  }
}
