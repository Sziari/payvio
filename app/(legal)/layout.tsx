import Link from "next/link";
import { brand } from "@/config/brand";
import { legal } from "@/config/legal";
import { formatDate } from "@/lib/dates";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={brand.logo} alt="" className="size-7 rounded-md" />
            {brand.name}
          </Link>
          <nav className="flex gap-4 text-sm text-muted">
            <Link href="/privacy" className="hover:text-text">Privacy</Link>
            <Link href="/terms" className="hover:text-text">Terms</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10">
        <p className="mb-6 text-sm text-muted">Effective {formatDate(legal.effectiveDate)}</p>
        <article className="legal space-y-4 text-[15px] leading-7">{children}</article>
      </main>
    </div>
  );
}
