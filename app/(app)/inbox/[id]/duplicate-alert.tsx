"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui";
import { clearDuplicate, deleteInvoice } from "../actions";

/** Big red warning on an invoice that looks like a copy, with the two ways to resolve it. */
export function DuplicateAlert(p: {
  id: string;
  reasonText: string;
  original: { id: string; vendorName: string | null; invoiceNumber: string | null; status: string; total: string; date: string };
  canDelete: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div role="alert" className="mb-4 rounded-2xl border-2 border-danger/50 bg-danger/10 p-4">
      <p className="flex items-center gap-2 font-semibold text-danger">
        <AlertTriangle className="size-5" /> Possible duplicate: don&apos;t pay this twice
      </p>
      <p className="mt-1 text-sm">
        It has the {p.reasonText} as{" "}
        <Link href={`/inbox/${p.original.id}`} className="font-semibold underline">
          {p.original.vendorName} invoice #{p.original.invoiceNumber ?? "(no number)"}
        </Link>{" "}
        ({p.original.total}, {p.original.date}, {p.original.status}). It can&apos;t be confirmed, scheduled or paid until you decide.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {p.canDelete && (
          <form action={deleteInvoice.bind(null, p.id)}>
            <Button variant="danger" size="sm" disabled={pending}>
              Delete this copy
            </Button>
          </form>
        )}
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await clearDuplicate(p.id);
              if (!r.ok) setError(r.error ?? "Couldn't save.");
              router.refresh();
            })
          }
        >
          Not a duplicate
        </Button>
        <Link href={`/inbox/${p.original.id}`} className="inline-flex h-9 items-center px-2 text-sm font-medium underline">
          Compare with the original
        </Link>
      </div>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
