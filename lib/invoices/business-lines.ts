import type { Company } from "@/lib/types";

/** Address, phone, email (if shown on documents) and license, one per line. */
export function businessLines(c: Company): string[] {
  const street = [c.address, c.address2].filter(Boolean).join(", ");
  const city = [c.city, [c.state, c.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return [street, city, c.phone, c.showEmailOnDocuments ? c.email : null, c.licenseNumber ? `License ${c.licenseNumber}` : null].filter(
    Boolean,
  ) as string[];
}
