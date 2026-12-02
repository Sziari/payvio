"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button, Card, EmptyState, Table, Td, Th } from "@/components/ui";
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
