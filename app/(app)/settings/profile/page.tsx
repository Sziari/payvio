import { requireContext } from "@/lib/data/context";
import { PageHeader } from "@/components/ui";
import { ProfileForm } from "./profile-form";

export default async function ProfilePage() {
  const { user } = await requireContext();
  return (
    <>
      <PageHeader title="Profile" description="Your own details. Teammates see your name on approvals." />
      <ProfileForm fullName={user.fullName ?? ""} phone={user.phone ?? ""} email={user.email ?? ""} role={user.role} />
    </>
  );
}
