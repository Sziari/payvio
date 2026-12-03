"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { brand } from "@/config/brand";
import { features } from "@/config/features";
import { Button, Field, Input, Notice } from "@/components/ui";
import { cn } from "@/lib/utils";
import { signIn, signUp } from "./actions";

type Tab = "signin" | "signup";

/** One page for both: existing customers sign in, new customers create an account. */
export function AuthTabs({ initial, notice }: { initial: Tab; notice?: string | null }) {
  const [tab, setTab] = useState<Tab>(initial);
  const [signInState, signInAction, signingIn] = useActionState(signIn, undefined);
  const [signUpState, signUpAction, signingUp] = useActionState(signUp, undefined);

  const switchTo = (t: Tab) => {
    setTab(t);
    // Keep the address bar in step, so a shared link opens the right tab
    window.history.replaceState(null, "", t === "signin" ? "/login" : "/signup");
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel (large screens) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-primary p-12 text-white lg:flex">
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-accent/20 blur-3xl" />
        <Link href="/" className="relative flex items-center gap-2 text-lg font-semibold">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={brand.logo} alt="" className="size-9 rounded-lg" />
          {brand.name}
        </Link>
        <div className="relative">
          <h2 className="text-4xl font-semibold leading-tight tracking-tight">
            Know your cash.
            <br />
            Know your jobs.
          </h2>
          <ul className="mt-8 space-y-3 text-white/80">
            {[
              "Supplier invoices read and tagged to the right job",
              "Job cost against budget, as it happens",
              "Cash forecast 13 weeks ahead",
              features.quickbooksComingSoon ? "Connects to your bank (QuickBooks coming soon)" : "Connects to your bank and QuickBooks",
            ].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <CheckCircle2 className="size-5 text-accent" /> {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/60">Built for trade subcontractors.</p>
      </aside>

      {/* Forms */}
      <main className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <Link href="/" className="mb-8 flex items-center justify-center gap-2 text-lg font-semibold lg:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={brand.logo} alt="" className="size-9 rounded-lg" />
            {brand.name}
          </Link>

          <h1 className="text-2xl font-semibold tracking-tight">
            {tab === "signin" ? "Welcome back" : `Create your ${brand.name} account`}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {tab === "signin" ? "Sign in to your company's account." : "Free during the pilot. No credit card needed."}
          </p>

          <div role="tablist" aria-label="Sign in or create an account" className="mt-6 grid grid-cols-2 rounded-lg bg-surface-2 p-1">
            {(
              [
                ["signin", "Sign in"],
                ["signup", "Create account"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                role="tab"
                type="button"
                aria-selected={tab === key}
                onClick={() => switchTo(key)}
                className={cn(
                  "rounded-md py-2 text-sm font-medium text-muted transition-colors",
                  tab === key && "bg-surface text-text shadow-sm ring-1 ring-border",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {notice && (
            <Notice tone="accent" className="mt-4">
              {notice}
            </Notice>
          )}

          {tab === "signin" ? (
            <form action={signInAction} className="mt-6 space-y-4">
              <Field label="Work email">
                <Input name="email" type="email" autoComplete="email" required />
              </Field>
              <Field label="Password">
                <Input name="password" type="password" autoComplete="current-password" required />
              </Field>
              <div className="-mt-1 text-right">
                <Link href="/forgot-password" className="text-xs text-muted underline">
                  Forgot your password?
                </Link>
              </div>
              {signInState?.error && <Notice tone="danger">{signInState.error}</Notice>}
              <Button className="w-full" size="lg" disabled={signingIn}>
                {signingIn ? "Signing in..." : "Sign in"}
              </Button>
              <p className="text-center text-sm text-muted">
                New to {brand.name}?{" "}
                <button type="button" onClick={() => switchTo("signup")} className="font-medium text-text underline">
                  Create an account
                </button>
              </p>
            </form>
          ) : (
            <form action={signUpAction} className="mt-6 space-y-4">
              <Field label="Work email">
                <Input name="email" type="email" autoComplete="email" required />
              </Field>
              <Field label="Password" hint="At least 8 characters.">
                <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
              </Field>
              {signUpState?.error && <Notice tone="danger">{signUpState.error}</Notice>}
              {signUpState?.message && <Notice tone="success">{signUpState.message}</Notice>}
              <Button className="w-full" size="lg" disabled={signingUp}>
                {signingUp ? "Creating account..." : "Create account"}
              </Button>
              <p className="text-center text-xs text-muted">
                By creating an account you agree to the{" "}
                <Link href="/terms" className="underline">Terms of Service</Link> and{" "}
                <Link href="/privacy" className="underline">Privacy Policy</Link>.
              </p>
              <p className="text-center text-sm text-muted">
                Already have an account?{" "}
                <button type="button" onClick={() => switchTo("signin")} className="font-medium text-text underline">
                  Sign in
                </button>
              </p>
            </form>
          )}

          <p className="mt-10 flex justify-center gap-4 text-xs text-muted">
            <Link href="/" className="hover:text-text">Home</Link>
            <Link href="/privacy" className="hover:text-text">Privacy</Link>
            <Link href="/terms" className="hover:text-text">Terms</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
