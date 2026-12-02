"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Check, ChevronDown, ChevronUp, Plus, Search, X } from "lucide-react";
import { clientPortals, clientTypes, defaultClientType } from "@/config/clients";
import { Button, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { Client } from "@/lib/types";
import { addClient, updateClient, type ClientInput } from "./actions";

const Optional = () => <span className="ml-1.5 font-normal text-muted">Optional</span>;

/** Pick the job's client from the list, or add a new one without leaving the page. */
export function ClientPicker({ clients: initial, value }: { clients: Client[]; value: string | null }) {
  const [clients, setClients] = useState(initial);
  const [selected, setSelected] = useState<string | null>(value);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState<string | null>(null); // name to start the new client with
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const current = clients.find((c) => c.id === selected) ?? null;
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? clients.filter((c) => c.name.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q)) : clients;
  }, [clients, query]);

  return (
    <div ref={box} className="relative">
      <input type="hidden" name="clientId" value={selected ?? ""} />
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3.5 text-left text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {current ? (
          <span className="min-w-0 truncate">
            <span className="font-medium">{current.name}</span>
            {current.clientType && <span className="ml-2 text-muted">{current.clientType}</span>}
          </span>
        ) : (
          <span className="text-muted">Select a client</span>
        )}
        <ChevronDown className="size-4 shrink-0 text-muted" />
      </button>

      {open && (
        <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-border bg-surface shadow-card">
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="size-4 text-muted" />
            <input
              autoFocus
              className="h-10 w-full bg-transparent text-sm outline-none"
              placeholder="Search clients"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <ul role="listbox" className="max-h-64 overflow-y-auto py-1">
            {matches.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={c.id === selected}
                  onClick={() => { setSelected(c.id); setOpen(false); setQuery(""); }}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-surface-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.name}</span>
                    <span className="block truncate text-xs text-muted">{[c.clientType, c.email].filter(Boolean).join(" · ")}</span>
                  </span>
                  {c.id === selected && <Check className="size-4 shrink-0 text-success" />}
                </button>
              </li>
            ))}
            {matches.length === 0 && (
              <li className="px-3 py-3 text-sm text-muted">{clients.length ? "No client by that name yet." : "No clients yet."}</li>
            )}
          </ul>
          <div className="border-t border-border p-1">
            {selected && (
              <button type="button" onClick={() => { setSelected(null); setOpen(false); }} className="w-full rounded-lg px-3 py-2 text-left text-sm text-muted hover:bg-surface-2">
                No client
              </button>
            )}
            <button
              type="button"
              onClick={() => { setAdding(query.trim()); setOpen(false); setQuery(""); }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-surface-2"
            >
              <Plus className="size-4" /> {query.trim() ? `Create new client "${query.trim()}"` : "Create new client"}
            </button>
          </div>
        </div>
      )}

      {adding !== null && (
        <ClientDialog
          initialName={adding}
          onClose={() => setAdding(null)}
          onSaved={(c) => {
            setClients((list) => [...list, c].sort((a, b) => a.name.localeCompare(b.name)));
            setSelected(c.id);
            setAdding(null);
          }}
        />
      )}
    </div>
  );
}

/** Add a client, or edit one (pass `client`). */
export function ClientDialog({
  initialName = "",
  client,
  onClose,
  onSaved,
}: {
  initialName?: string;
  client?: Client;
  onClose: () => void;
  onSaved: (c: Client) => void;
}) {
  const [f, setF] = useState<ClientInput>(
    client
      ? {
          name: client.name,
          email: client.email ?? "",
          clientType: client.clientType ?? defaultClientType,
          additionalEmails: client.additionalEmails.join(", "),
          address: client.address ?? "",
          phone: client.phone ?? "",
          paymentPortalName: client.paymentPortalName ?? "",
          paymentPortalUrl: client.paymentPortalUrl ?? "",
          billingNotes: client.billingNotes ?? "",
        }
      : { name: initialName, email: "", clientType: defaultClientType, additionalEmails: "", address: "", phone: "", paymentPortalName: "", paymentPortalUrl: "", billingNotes: "" },
  );
  const [more, setMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof ClientInput, v: string) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);

  const save = () =>
    start(async () => {
      const r = client ? await updateClient(client.id, f) : await addClient(f);
      if (r.ok) onSaved(r.client);
      else setError(r.error);
    });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="add-client-title" className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-surface p-6 shadow-card sm:rounded-2xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="add-client-title" className="text-2xl font-bold tracking-tight">{client ? "Edit client" : "Add client"}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-muted hover:bg-surface-2 hover:text-text">
            <X className="size-6" />
          </button>
        </div>

        {/* Not a <form>: this sits inside the job form */}
        <div className="space-y-5" onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && (e.preventDefault(), save())}>
          <Field label="Name">
            <Input autoFocus value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Joe Smith or Summit General Contractors" />
          </Field>
          <Field label={<>Email <Optional /></>} hint="Where invoices for this client are sent.">
            <Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} placeholder="ap@summitgc.com" />
          </Field>

          <div className="border-t border-border pt-4">
            <button type="button" onClick={() => setMore((m) => !m)} className="flex items-center gap-2 text-[15px] font-semibold" aria-expanded={more}>
              {more ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />} Additional information
            </button>
          </div>

          <div className={cn("space-y-5", !more && "hidden")}>
            <Field label="Client type">
              <Select value={f.clientType} onChange={(e) => set("clientType", e.target.value)}>
                {clientTypes.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
            </Field>
            <Field label={<>Additional emails <Optional /></>} hint="For example the project manager. Separate with commas.">
              <Input value={f.additionalEmails} onChange={(e) => set("additionalEmails", e.target.value)} placeholder="Enter email addresses, separated by commas" />
            </Field>
            <Field label={<>Address <Optional /></>} hint="Their billing or office address, shown on invoices.">
              <Input value={f.address} onChange={(e) => set("address", e.target.value)} placeholder="455 Nut Tree Rd, Vacaville, CA 95687" />
            </Field>
            <Field label={<>Phone <Optional /></>}>
              <Input type="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} placeholder="(234) 123-4567" />
            </Field>
            <div className="border-t border-border pt-4">
              <p className="text-[15px] font-semibold">How they pay you</p>
              <p className="text-xs text-muted">If this GC makes you submit invoices or pay apps through their own system, add it here.</p>
            </div>
            <Field label="Their invoicing / payment system">
              <Select value={f.paymentPortalName} onChange={(e) => set("paymentPortalName", e.target.value)}>
                <option value="">None: they pay from our invoice</option>
                {clientPortals.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
            </Field>
            {f.paymentPortalName && (
              <Field label={<>Link to their portal <Optional /></>} hint="Where you log in to submit invoices for this client.">
                <Input value={f.paymentPortalUrl} onChange={(e) => set("paymentPortalUrl", e.target.value)} placeholder="https://app.procore.com" />
              </Field>
            )}
            <Field label={<>Billing notes <Optional /></>} hint="For example: pay apps due by the 25th, lien waiver with every invoice, PM must approve.">
              <Textarea rows={2} value={f.billingNotes} onChange={(e) => set("billingNotes", e.target.value)} />
            </Field>
          </div>

          {error && <Notice tone="danger">{error}</Notice>}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" variant="accent" disabled={pending || !f.name.trim()} onClick={save}>
              {pending ? "Saving..." : client ? "Save" : "Add client"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
