"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button, Field, Input, Notice, Textarea } from "@/components/ui";
import { answerEstimate } from "./actions";

export function EstimateAnswerForm({ token, amount, signature, terms }: { token: string; amount: string; signature: boolean; terms: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const answer = (accept: boolean) =>
    start(async () => {
      const r = await answerEstimate(token, accept, name, reason, agreed);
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
          <Button variant="danger" disabled={pending} onClick={() => answer(false)}>Decline estimate</Button>
          <Button variant="ghost" onClick={() => setDeclining(false)}>Back</Button>
        </div>
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    );

  return (
    <div className="space-y-3">
      <Field label={signature ? "Sign by typing your full name" : "Your full name"}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" autoComplete="name" className={signature ? "font-[cursive] text-xl italic" : ""} />
      </Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 size-4" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>
          I accept this estimate for {amount}
          {terms ? " and its terms and conditions" : ""}
          {signature ? ", and agree my typed name is my electronic signature" : ""}.
        </span>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button variant="success" size="lg" disabled={pending || name.trim().length < 2 || !agreed} onClick={() => answer(true)}>
          <CheckCircle2 /> {pending ? "Saving..." : signature ? "Sign and accept" : "Accept"}
        </Button>
        <Button variant="ghost" size="lg" onClick={() => setDeclining(true)}>Decline</Button>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
