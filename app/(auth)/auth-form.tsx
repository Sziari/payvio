"use client";

import Link from "next/link";
import { useActionState } from "react";
import { brand } from "@/config/brand";
import { Button, Card, Field, Input, Notice } from "@/components/ui";
import type { FormState } from "./actions";

type Props = {
  title: string;
  subtitle: string;
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  submitLabel: string;
  fields: { name: string; label: string; type?: string; autoComplete?: string; hint?: string }[];
  footer?: { text: string; href: string; link: string };
  extraLink?: { href: string; label: string };
  /** Show "By continuing you agree to the Terms and Privacy Policy" */
  consent?: boolean;
};

export function AuthForm({ title, subtitle, action, submitLabel, fields, footer, extraLink, consent }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={brand.logo} alt={brand.name} className="mx-auto size-11 rounded-xl" />
          <p className="mt-2 text-xl font-semibold">{brand.name}</p>
          <p className="text-sm text-muted">{brand.tagline}</p>
        </div>
        <Card className="p-6">
          <h1 className="text-xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
          <form action={formAction} className="mt-5 space-y-4">
            {fields.map((f) => (
              <Field key={f.name} label={f.label} hint={f.hint}>
                <Input name={f.name} type={f.type ?? "text"} autoComplete={f.autoComplete} required />
              </Field>
            ))}
            {state?.error && <Notice tone="danger">{state.error}</Notice>}
            {state?.message && <Notice tone="success">{state.message}</Notice>}
            <Button className="w-full" size="lg" disabled={pending}>
              {pending ? "One moment..." : submitLabel}
            </Button>
          </form>
        </Card>
        {extraLink && (
          <p className="mt-4 text-center text-sm">
            <Link href={extraLink.href} className="text-muted underline">
              {extraLink.label}
            </Link>
          </p>
        )}
        {consent && (
          <p className="mt-4 text-center text-xs text-muted">
            By continuing you agree to the{" "}
            <Link href="/terms" className="underline">Terms of Service</Link> and{" "}
            <Link href="/privacy" className="underline">Privacy Policy</Link>.
          </p>
        )}
        {footer && (
          <p className="mt-4 text-center text-sm text-muted">
            {footer.text}{" "}
            <Link href={footer.href} className="font-medium text-text underline">
              {footer.link}
            </Link>
          </p>
        )}
        <p className="mt-8 flex justify-center gap-4 text-xs text-muted">
          <Link href="/privacy" className="hover:text-text">Privacy</Link>
          <Link href="/terms" className="hover:text-text">Terms</Link>
        </p>
      </div>
    </main>
  );
}
