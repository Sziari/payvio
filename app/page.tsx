import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  Banknote,
  BarChart3,
  Building2,
  CheckCircle2,
  FileStack,
  HardHat,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Users,
} from "lucide-react";
import { brand } from "@/config/brand";
import { legal } from "@/config/legal";
import { loadContext } from "@/lib/data/context";
import { buttonVariants } from "@/components/ui";
import { HeroVisual } from "@/components/marketing/hero-visual";
import { cn } from "@/lib/utils";
import { features as featureFlags } from "@/config/features";

export const metadata: Metadata = {
  title: `${brand.name}: cash flow and job cost for subcontractors`,
  description:
    "Payvio reads your supplier invoices, tags each one to the right job, and shows your cash 13 weeks ahead. Built for trade subcontractors.",
};

export const dynamic = "force-dynamic";

const features = [
  {
    icon: FileStack,
    title: "AP inbox that reads invoices for you",
    body: "Drop in PDFs or phone photos, or have suppliers email them in. Payvio reads supplier, invoice number, line items, tax and total, splits statements that hold several invoices, and flags duplicates and late fees.",
  },
  {
    icon: HardHat,
    title: "Every invoice on the right job",
    body: "Invoices are matched to jobs by ship-to address or job number, with the cost type picked for you. You confirm with one tap, next to the original document.",
  },
  {
    icon: BarChart3,
    title: "Job cost vs budget, as it happens",
    body: "See cost by job, supplier, month and cost type against budget, without waiting for month-end. Export any job to Excel.",
  },
  {
    icon: TrendingUp,
    title: "13-week cash forecast",
    body: "Customer payments in, payroll, loans, leases and supplier bills out. Payvio warns you before cash drops below your minimum, and lets you see what happens if a GC pays late.",
  },
  {
    icon: Banknote,
    title: "Your bank, connected",
    body: "Link your business bank in a minute through Plaid, so cash on hand is always the real number. Read-only: Payvio can never move money.",
  },
  {
    icon: Building2,
    title: featureFlags.quickbooksComingSoon ? "QuickBooks sync (coming soon)" : "Works with QuickBooks",
    body: featureFlags.quickbooksComingSoon
      ? "Keep your accounting where it is. Soon, approved invoices will go to QuickBooks Online as bills, already coded to the right expense account."
      : "Keep your accounting where it is. Approved invoices go to QuickBooks Online as bills, already coded to the right expense account.",
  },
];

const steps = [
  { title: "Add your jobs", body: "Job names, numbers and site addresses, so invoices land in the right place." },
  { title: "Send in your invoices", body: "Upload, snap a photo, or forward supplier emails. The AI does the typing." },
  { title: "Check, confirm, decide", body: "Review each invoice in seconds, then watch job costs and cash update on their own." },
];

const faqs = [
  {
    q: "Do I have to change my accounting system?",
    a: featureFlags.quickbooksComingSoon
      ? "No. Payvio sits in front of your accounting: it handles invoice intake, job costing and cash planning. A QuickBooks Online connection that sends approved bills over is coming soon."
      : "No. Payvio sits in front of QuickBooks Online: it handles invoice intake, job costing and cash planning, then sends approved bills to QuickBooks.",
  },
  {
    q: "How accurate is the AI?",
    a: "It reads most supplier invoices correctly, but nothing counts until a person on your team confirms it next to the original document. Numbers that don't add up are flagged.",
  },
  {
    q: "Is my bank information safe?",
    a: "Bank connections go through Plaid, used by thousands of financial apps. You sign in on Plaid's screen; Payvio never sees your bank password, only reads balances and transactions, and stores access tokens encrypted.",
  },
  {
    q: "Who is Payvio for?",
    a: "Trade subcontractors, roughly $2M to $20M a year: concrete, framing, electrical, plumbing, HVAC and more. Owners, office managers, project managers and estimators each get the right access.",
  },
  {
    q: "What does it cost?",
    a: "We're onboarding a small group of pilot companies now, free during the pilot. Pricing will be announced before the pilot ends, and pilot customers get early pricing.",
  },
];

export default async function HomePage() {
  const ctx = await loadContext();
  const signedIn = !!ctx.user;

  return (
    <div className="min-h-screen bg-surface text-text">
      {/* Navigation */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-surface/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2 text-lg font-semibold">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={brand.logo} alt="" className="size-8 rounded-lg" />
            {brand.name}
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-muted md:flex">
            <a href="#features" className="hover:text-text">Features</a>
            <a href="#how" className="hover:text-text">How it works</a>
            <a href="#security" className="hover:text-text">Security</a>
            <a href="#faq" className="hover:text-text">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            {signedIn ? (
              <Link href="/dashboard" className={buttonVariants({ size: "sm" })}>
                Open {brand.name} <ArrowRight />
              </Link>
            ) : (
              <>
                <Link href="/login" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "hidden sm:inline-flex")}>
                  Sign in
                </Link>
                <Link href="/signup" className={buttonVariants({ size: "sm" })}>
                  Start free pilot
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-2 lg:pb-24 lg:pt-20">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-medium text-muted">
              <span className="size-1.5 rounded-full bg-accent" /> Built for trade subcontractors
            </p>
            <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl lg:text-[3.4rem]">
              Know your cash.
              <br />
              <span className="text-muted">Know your jobs.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
              {brand.name} reads your supplier invoices, puts every one on the right job, and shows your cash 13 weeks
              ahead, so you find the problem job or the tight payroll week before it finds you.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className={buttonVariants({ size: "lg" })}>
                Start your free pilot <ArrowRight />
              </Link>
              <a href="#how" className={buttonVariants({ size: "lg", variant: "outline" })}>
                See how it works
              </a>
            </div>
            <ul className="mt-8 grid gap-2 text-sm text-muted sm:grid-cols-2">
              {["No credit card for the pilot", featureFlags.quickbooksComingSoon ? "QuickBooks sync coming soon" : "Works with QuickBooks Online", "Set up in an afternoon", "Your data stays yours"].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-success" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <HeroVisual />
        </section>

        {/* Problem */}
        <section className="border-y border-border bg-bg">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 className="max-w-2xl text-2xl font-semibold tracking-tight sm:text-3xl">Sound familiar?</h2>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {[
                ["Invoices everywhere", "Supplier invoices and statements pile up in email, glove boxes and the office inbox, and someone has to key every line."],
                ["Job cost shows up too late", "You find out a job went over on material or trucking at month-end, when it's too late to do anything about it."],
                ["Payroll Friday surprises", "A GC pays two weeks late and suddenly cash is tight. You saw it coming only in hindsight."],
              ].map(([t, b]) => (
                <div key={t} className="rounded-xl border border-border bg-surface p-6">
                  <p className="font-semibold">{t}</p>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{b}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
          <p className="text-sm font-semibold text-accent">What {brand.name} does</p>
          <h2 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight">From supplier invoice to cash decision, in one place</h2>
          <div className="mt-10 grid gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title}>
                <span className="grid size-10 place-items-center rounded-lg bg-primary text-white">
                  <f.icon className="size-5" />
                </span>
                <h3 className="mt-4 font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-20 bg-primary text-white">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {steps.map((s, i) => (
                <li key={s.title} className="rounded-xl border border-white/15 bg-white/5 p-6">
                  <span className="grid size-9 place-items-center rounded-full bg-accent font-semibold text-black">{i + 1}</span>
                  <p className="mt-4 text-lg font-semibold">{s.title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-white/75">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Built for the team */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-3">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight">Built for how subs actually work</h2>
              <p className="mt-3 text-muted">Simple enough for the field, detailed enough for the office.</p>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:col-span-2">
              {[
                [Users, "The right access for each role", "Owners, office managers, project managers and estimators. Approval limits you set, such as owner sign-off over $5,000."],
                [Smartphone, "Works on a phone", "Snap a delivery ticket or invoice from the truck. Every screen works on mobile."],
                [Mail, "Email-in invoices", "Each company gets its own invoice address to give suppliers. Statements with many invoices are split automatically."],
                [ShieldCheck, "Catches costly mistakes", "Duplicate invoices, finance charges and expiring early-pay discounts are flagged before you pay."],
              ].map(([Icon, t, b]) => {
                const I = Icon as typeof Users;
                return (
                  <div key={t as string} className="flex gap-4">
                    <I className="mt-0.5 size-5 shrink-0 text-accent" />
                    <div>
                      <p className="font-semibold">{t as string}</p>
                      <p className="mt-1 text-sm leading-relaxed text-muted">{b as string}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Security */}
        <section id="security" className="scroll-mt-20 border-y border-border bg-bg">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2">
            <div>
              <Lock className="size-8 text-accent" />
              <h2 className="mt-4 text-3xl font-semibold tracking-tight">Your numbers are private</h2>
              <p className="mt-3 text-muted">
                Financial data deserves serious protection. Here is exactly how we handle yours.
              </p>
              <Link href="/privacy" className="mt-5 inline-flex items-center gap-1 text-sm font-medium underline">
                Read our privacy policy <ArrowRight className="size-4" />
              </Link>
            </div>
            <ul className="space-y-4">
              {[
                "Encrypted in transit and at rest. Bank and QuickBooks tokens get an extra layer of AES-256 encryption.",
                "Each company's data is walled off at the database level. No customer can ever see another's.",
                "Bank access is read-only through Plaid. We never see bank passwords and can't move money.",
                "Every AI-read value is confirmed by a person before it counts.",
                "We never sell your data or use it for advertising.",
              ].map((t) => (
                <li key={t} className="flex gap-3 rounded-lg border border-border bg-surface p-4 text-sm">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> {t}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-20 sm:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight">Questions</h2>
          <div className="mt-8 divide-y divide-border rounded-xl border border-border">
            {faqs.map((f) => (
              <details key={f.q} className="group p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {f.q}
                  <span className="text-muted transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final call to action */}
        <section className="px-4 pb-20 sm:px-6">
          <div className="mx-auto max-w-6xl rounded-2xl bg-primary px-6 py-14 text-center text-white sm:px-12">
            <h2 className="text-3xl font-semibold tracking-tight">See your cash 13 weeks out, starting this week</h2>
            <p className="mx-auto mt-3 max-w-xl text-white/75">
              Join the pilot. We&apos;ll help you set up your jobs and first invoices.
            </p>
            <Link href="/signup" className={cn(buttonVariants({ size: "lg", variant: "accent" }), "mt-8")}>
              Start your free pilot <ArrowRight />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            © {new Date().getFullYear()} {legal.companyLegalName}
          </p>
          <nav className="flex gap-5">
            <Link href="/privacy" className="hover:text-text">Privacy</Link>
            <Link href="/terms" className="hover:text-text">Terms</Link>
            <Link href="/login" className="hover:text-text">Sign in</Link>
            {legal.contactEmail && (
              <a href={`mailto:${legal.contactEmail}`} className="hover:text-text">Contact</a>
            )}
          </nav>
        </div>
      </footer>
    </div>
  );
}
