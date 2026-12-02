import type { Company } from "@/lib/types";

// Shared by the Business page (server) and its form (browser).
export type BusinessFields = {
  name: string;
  email: string;
  showEmailOnDocuments: boolean;
  address: string;
  address2: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  licenseNumber: string;
  defaultInvoiceMemo: string;
  defaultPaymentTermsDays: string;
  defaultRetentionPercent: string;
  paymentPortalUrl: string;
  paymentPortalLabel: string;
  paymentInstructions: string;
};

export function toFields(c: Company): BusinessFields {
  return {
    name: c.name,
    email: c.email ?? "",
    showEmailOnDocuments: c.showEmailOnDocuments,
    address: c.address ?? "",
    address2: c.address2 ?? "",
    city: c.city ?? "",
    state: c.state ?? "",
    zip: c.zip ?? "",
    phone: c.phone ?? "",
    licenseNumber: c.licenseNumber ?? "",
    defaultInvoiceMemo: c.defaultInvoiceMemo ?? "",
    defaultPaymentTermsDays: c.defaultPaymentTermsDays?.toString() ?? "",
    defaultRetentionPercent: c.defaultRetentionPercent?.toString() ?? "",
    paymentPortalUrl: c.paymentPortalUrl ?? "",
    paymentPortalLabel: c.paymentPortalLabel ?? "",
    paymentInstructions: c.paymentInstructions ?? "",
  };
}
