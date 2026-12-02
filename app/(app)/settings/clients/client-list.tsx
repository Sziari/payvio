"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ExternalLink, Pencil, Plus } from "lucide-react";
import { Badge, Button, Card, EmptyState, Table, Td, Th } from "@/components/ui";
import { ClientDialog } from "@/app/(app)/jobs/client-picker";
import type { Client } from "@/lib/types";

export function ClientList({ clients, jobCount }: { clients: Client[]; jobCount: Record<string, number> }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Client | "new" | null>(null);
  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setEditing("new")}>
          <Plus /> Add client
        </Button>
      </div>
      <Card className="overflow-hidden">
        {clients.length === 0 ? (
          <EmptyState title="No clients yet">Add clients here, or when you create a job.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Client</Th>
                <Th className="hidden md:table-cell">Email</Th>
                <Th>How they pay you</Th>
                <Th className="hidden sm:table-cell text-right">Active jobs</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id}>
                  <Td>
                    <p className="font-semibold">{c.name}</p>
                    {c.clientType && <p className="text-xs text-muted">{c.clientType}</p>}
                  </Td>
                  <Td className="hidden md:table-cell">{c.email ?? <span className="text-muted">-</span>}</Td>
                  <Td>
                    {c.paymentPortalName ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <Badge tone="primary">Submit through {c.paymentPortalName}</Badge>
                        {c.paymentPortalUrl && (
                          <a href={c.paymentPortalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs underline">
                            Open <ExternalLink className="size-3" />
                          </a>
                        )}
                      </span>
                    ) : (
                      <span className="text-sm text-muted">From your invoice</span>
                    )}
                    {c.billingNotes && <p className="mt-1 max-w-xs truncate text-xs text-muted">{c.billingNotes}</p>}
                  </Td>
                  <Td className="hidden sm:table-cell text-right tabular">{jobCount[c.id] ?? 0}</Td>
                  <Td className="text-right">
                    <Button variant="ghost" size="sm" onClick={() => setEditing(c)}>
                      <Pencil /> Edit
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {editing && (
        <ClientDialog
          client={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
