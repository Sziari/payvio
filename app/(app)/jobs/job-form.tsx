"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { costTypes } from "@/config/workflows";
import { features } from "@/config/features";
import {
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Notice,
} from "@/components/ui";
import { centsToInput } from "@/lib/money";
import type { Client, Job } from "@/lib/types";
import { ClientPicker } from "./client-picker";
import { SovEditor } from "./sov-editor";
import type { SovLine } from "@/lib/schedule-of-values";
import { formatMoney } from "@/lib/money";
import { saveJob } from "./actions";

export function JobForm({
  job,
  clients,
  sov,
  billed,
}: {
  job?: Job;
  clients: Client[];
  sov: SovLine[];
  billed: Record<string, number>;
}) {
  const [state, action, pending] = useActionState(saveJob, undefined);
  const [sovTotal, setSovTotal] = useState({
    cents: sov.reduce((t, l) => t + l.scheduledValueCents, 0),
    lines: sov.length,
  });
  return (
    <form action={action} className="space-y-6">
      {job && <input type="hidden" name="id" value={job.id} />}
      <Card>
        <CardHeader title="Job details" />
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <Field label="Job name" className="sm:col-span-2">
            <Input
              name="name"
              defaultValue={job?.name}
              placeholder="Dixon Warehouse Slab"
              required
            />
          </Field>
          <Field
            label="Client"
            hint="Who you're doing the work for. Not listed? Choose Create new client."
            className="sm:col-span-2"
          >
            <ClientPicker clients={clients} value={job?.clientId ?? null} />
          </Field>
          <Field
            label="Job number"
            hint="Suppliers often print this on invoices. It helps match them."
          >
            <Input
              name="jobNumber"
              defaultValue={job?.jobNumber ?? ""}
              placeholder="2401"
            />
          </Field>
          <Field
            label="Job address"
            hint="Used to match supplier invoices by ship-to address."
          >
            <Input
              name="address"
              defaultValue={job?.address ?? ""}
              placeholder="2700 Plaza Ct"
            />
          </Field>
          <Field label="City">
            <Input
              name="city"
              defaultValue={job?.city ?? ""}
              placeholder="Dixon"
            />
          </Field>
          {sovTotal.lines > 0 ? (
            <Field
              label="Contract amount"
              hint="The total of the schedule of values below. Approved change orders are added on top."
            >
              <p className="tabular flex h-11 items-center rounded-xl bg-surface-2 px-3.5 font-semibold">
                {formatMoney(sovTotal.cents)}
              </p>
            </Field>
          ) : (
            <Field
              label="Contract amount ($)"
              hint="Or add a schedule of values below and it adds up for you."
            >
              <Input
                name="contract"
                inputMode="decimal"
                defaultValue={centsToInput(job?.contractCents)}
                placeholder="185000"
              />
            </Field>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Schedule of values"
          description="Break the contract into the lines you'll bill against, for example Mobilization, Foundations, Slab. Every invoice for this job starts from these lines."
        />
        <SovEditor
          initial={sov}
          billed={billed}
          onTotal={(cents, lines) => setSovTotal({ cents, lines })}
        />
      </Card>

      {features.jobBudgets && (
        <Card>
          <CardHeader
            title="Budget by cost type"
            description="Leave blank if you don't budget that cost type."
          />
          <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {costTypes.map((t) => (
              <Field key={t} label={`${t} ($)`}>
                <Input
                  name={`budget:${t}`}
                  inputMode="decimal"
                  defaultValue={centsToInput(job?.budgets[t])}
                />
              </Field>
            ))}
          </div>
        </Card>
      )}

      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      <div className="flex gap-2">
        <Button disabled={pending}>
          {pending ? "Saving..." : job ? "Save changes" : "Add job"}
        </Button>
        <Link
          href={job ? `/jobs/${job.id}` : "/jobs"}
          className="inline-flex h-10 items-center px-3 text-sm text-muted"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
