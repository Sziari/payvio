"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button, Card, Notice } from "@/components/ui";
import type { SovLine } from "@/lib/schedule-of-values";
import { saveScheduleOfValues } from "../../../actions";
import { SovEditor } from "../../../sov-editor";

export function SovForm({ jobId, lines, billed }: { jobId: string; lines: SovLine[]; billed: Record<string, number> }) {
  const [state, action, pending] = useActionState(saveScheduleOfValues, undefined);
  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="id" value={jobId} />
      <Card className="overflow-hidden">
        <SovEditor initial={lines} billed={billed} />
      </Card>
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      <div className="flex gap-2">
        <Button disabled={pending}>{pending ? "Saving..." : "Save"}</Button>
        <Link href={`/jobs/${jobId}/contract`} className="inline-flex h-10 items-center px-3 text-sm text-muted">
          Cancel
        </Link>
      </div>
    </form>
  );
}
