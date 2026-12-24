import Link from "next/link";
import { Logo } from "./Logo";
import { MoneyMovingLink } from "./MoneyMovingLink";
import { LanguageMenu } from "./LanguageMenu";
import { getT } from "@/lib/i18n/server";
import { NOT_TRANSLATED } from "@/lib/i18n/core";

/** `translated`: this page is available in Spanish and Hindi. Otherwise, in those languages, it says it's English only. */
export async function SiteHeader({ caseId, right, translated = false }: { caseId?: string; right?: React.ReactNode; translated?: boolean }) {
  const { lang, t } = await getT();
  return (
    <header className="border-b border-rule bg-surface no-print">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
        <Link href="/" className="inline-flex min-h-14 items-center no-underline" aria-label={t("HoldLine home")}>
          <Logo />
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          {right}
          <MoneyMovingLink caseId={caseId} />
        </div>
      </div>
      {lang !== "en" && !translated && (
        <p lang={lang} className="mx-auto max-w-5xl px-4 pb-2 font-semibold">
          {NOT_TRANSLATED[lang]}
        </p>
      )}
    </header>
  );
}

export async function SiteFooter() {
  const { t } = await getT();
  return (
    <footer className="mt-16 border-t border-rule no-print">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 px-4 py-4 text-[0.9rem] text-ink-soft">
        <LanguageMenu />
        <Link href="/how-it-works" className="inline-flex min-h-14 items-center">{t("How it works")}</Link>
        <Link href="/privacy" className="inline-flex min-h-14 items-center">{t("Privacy")}</Link>
        <Link href="/account" className="inline-flex min-h-14 items-center">{t("Your account")}</Link>
        <Link href="/evidence" className="inline-flex min-h-14 items-center">{t("How well does it work?")}</Link>
        <span>{t("Not legal, medical or financial advice. In danger now, call your local emergency number.")}</span>
      </div>
    </footer>
  );
}
