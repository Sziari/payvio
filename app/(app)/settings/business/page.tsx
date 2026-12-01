import { requireContext } from "@/lib/data/context";
import { logoUrl } from "@/lib/company-logo";
import { BusinessForm } from "./business-form";
import { toFields } from "./fields";

export default async function BusinessSettingsPage() {
  const { repo, user } = await requireContext();
  const company = await repo.getCompany();
  return (
    <BusinessForm
      initial={toFields(company)}
      logoUrl={logoUrl(company.id, company.logoPath)}
      canEdit={user.role === "owner" || user.role === "office_manager"}
    />
  );
}
