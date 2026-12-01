"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button, Field, Input, Notice, Textarea } from "@/components/ui";
import { answerChangeOrder } from "./actions";

export function AnswerForm({ token, amount }: { token: string; amount: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const answer = (approve: boolean) =>
    start(async () => {
      const r = await answerChangeOrder(token, approve, name, reason);
      if (r.error) setError(r.error);
      else router.refresh();
    });

  if (declining)
    return (
      <div className="space-y-3">
        <Field label="Reason (optional)" hint="Let them know what you'd like changed.">
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="danger" disabled={pending} onClick={() => answer(false)}>
            Decline change order
          </Button>
          <Button variant="ghost" onClick={() => setDeclining(false)}>
            Back
          </Button>
        </div>
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    );

  return (
    <div className="space-y-3">
      <Field label="Your full name" hint={`Typing your name and approving authorizes this work for ${amount}.`}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" autoComplete="name" />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button variant="success" size="lg" disabled={pending || name.trim().length < 2} onClick={() => answer(true)}>
          <CheckCircle2 /> {pending ? "Saving..." : "Approve"}
        </Button>
        <Button variant="ghost" size="lg" onClick={() => setDeclining(true)}>
          Decline
        </Button>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
