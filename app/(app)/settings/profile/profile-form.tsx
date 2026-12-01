"use client";

import { useState, useTransition } from "react";
import { Button, Card, Field, Input, Notice } from "@/components/ui";
import { saveProfile, type Result } from "../actions";

const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  office_manager: "Office manager / AP",
  project_manager: "Project manager",
  estimator: "Estimator",
};

export function ProfileForm({ fullName, phone, email, role }: { fullName: string; phone: string; email: string; role: string }) {
  const [result, setResult] = useState<Result | null>(null);
  const [pending, start] = useTransition();
  return (
    <Card className="max-w-2xl p-6">
      <form action={(fd) => start(async () => setResult(await saveProfile(fd)))} className="space-y-5">
        <Field label="Full name">
          <Input name="fullName" defaultValue={fullName} autoComplete="name" placeholder="First and last name" />
        </Field>
        <Field label="Phone">
          <Input name="phone" type="tel" defaultValue={phone} autoComplete="tel" placeholder="(555) 123-4567" />
        </Field>
        <Field label="Email" hint="This is how you sign in. To change it, contact support.">
          <Input value={email} disabled readOnly className="bg-surface-2" />
        </Field>
        <Field label="Role" hint="Set by your company's owner in Your team.">
          <Input value={ROLE_LABEL[role] ?? role} disabled readOnly className="bg-surface-2" />
        </Field>
        <Button disabled={pending}>{pending ? "Saving..." : "Save"}</Button>
        {result && <Notice tone={result.ok ? "success" : "danger"}>{result.ok ? (result.message ?? "Saved.") : result.error}</Notice>}
      </form>
    </Card>
  );
}
