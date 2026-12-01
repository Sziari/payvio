import { roles } from "@/config/workflows";
import { requireContext } from "@/lib/data/context";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { InviteForm, SampleDataButton, TeamRow } from "../settings-forms";

export default async function TeamPage() {
  const { repo, user } = await requireContext();
  const members = await repo.listMembers();
  const isOwner = user.role === "owner";
  return (
    <>
      <PageHeader title="Your team" description="Everyone who can sign in to your company, and what they're allowed to approve." />
      <Card className="max-w-3xl">
        <CardHeader title={`${members.length} ${members.length === 1 ? "person" : "people"}`} />
        <ul className="divide-y divide-border">
          {members.map((m) => (
            <TeamRow key={m.userId} member={m} isMe={m.userId === user.id} canEdit={isOwner} roles={[...roles]} />
          ))}
        </ul>
        {isOwner && <InviteForm roles={[...roles]} />}
      </Card>

      {repo.mode === "live" && isOwner && (
        <Card className="mt-6 max-w-3xl">
          <CardHeader
            title="Try it with sample data"
            description="Adds 5 sample jobs, invoices, customer payments and payroll to an empty company so you can look around."
          />
          <div className="p-5">
            <SampleDataButton />
          </div>
        </Card>
      )}
    </>
  );
}
