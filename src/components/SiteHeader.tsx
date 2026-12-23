import Link from "next/link";
import { Logo } from "./Logo";
import { MoneyMovingLink } from "./MoneyMovingLink";

export function SiteHeader({ caseId, right }: { caseId?: string; right?: React.ReactNode }) {
  return (
    <header className="border-b border-rule bg-surface no-print">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
        <Link href="/" className="inline-flex min-h-14 items-center no-underline" aria-label="HoldLine home">
          <Logo />
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          {right}
          <MoneyMovingLink caseId={caseId} />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-rule no-print">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 px-4 py-4 text-[0.9rem] text-ink-soft">
        <Link href="/how-it-works" className="inline-flex min-h-14 items-center">How it works</Link>
        <Link href="/privacy" className="inline-flex min-h-14 items-center">Privacy</Link>
        <Link href="/account" className="inline-flex min-h-14 items-center">Your account</Link>
        <Link href="/evidence" className="inline-flex min-h-14 items-center">How well does it work?</Link>
        <span>Not legal, medical or financial advice. In danger now, call your local emergency number.</span>
      </div>
    </footer>
  );
}
