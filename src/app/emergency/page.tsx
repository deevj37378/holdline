import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { EmergencyFlow } from "./EmergencyFlow";
import { PACKS, COUNTRY_CODES, type CountryCode } from "@/lib/emergency/packs";
import { getSession } from "@/lib/auth";
import { getCaseView } from "@/lib/cases/repo";
import type { PaymentMethod } from "@/lib/emergency/plan";
import { OfflineReady } from "./OfflineReady";

export const metadata: Metadata = { title: "Help now" };

const FROM_CLAIM_METHOD: Record<string, PaymentMethod> = {
  bank_transfer: "bank_transfer",
  card: "card",
  cash: "cash_or_courier",
  gift_card: "gift_card",
  crypto: "crypto",
  wire: "money_transfer_service",
};

/** Works with no sign-in and no AI. With ?case=, it pre-fills what the case already knows. */
export default async function EmergencyPage({ searchParams }: { searchParams: Promise<{ case?: string; paid?: string }> }) {
  const { case: caseId, paid } = await searchParams;
  const countries = Object.values(PACKS).map((p) => ({ code: p!.code, name: p!.name, emergencyPhone: p!.emergencyNumber?.phone, emergencyNote: p!.emergencyNote }));
  let initial: { country?: CountryCode; method?: PaymentMethod; paid?: boolean; caller?: "self" | "relative" } = {};
  let back: { href: string; name: string } | null = null;
  if (caseId) {
    try {
      const s = await getSession();
      if (s) {
        const v = await getCaseView(caseId, s.user.id);
        back = { href: `/cases/${caseId}`, name: v.case.personName };
        // Arriving from a case means a relative is using it.
        initial.caller = "relative";
        const methods = v.payments.map((p) => FROM_CLAIM_METHOD[p.method ?? ""]).filter(Boolean);
        if (v.case.country && (COUNTRY_CODES as readonly string[]).includes(v.case.country)) initial.country = v.case.country as CountryCode;
        if (methods[0]) initial.method = methods[0];
        if (v.payments.some((p) => p.status === "made")) initial.paid = true;
      }
    } catch {
      initial = {}; // Emergency mode never fails because of a case lookup.
    }
  }
  if (paid === "1") initial.paid = true;
  const { t } = await getT();
  return (
    <>
      <SiteHeader translated />
      <main id="main" className="large-type mx-auto min-w-0 max-w-3xl px-4 pb-10 pt-6 [overflow-wrap:anywhere]">
        {back && (
          <Link href={back.href} className="mb-3 inline-flex min-h-12 items-center font-semibold">
            ← {t("Back to {name}'s case", { name: back.name })}
          </Link>
        )}
        <h1 className="text-[1.9rem] font-bold leading-tight">{t("Something has already happened")}</h1>
        <p className="mt-2 max-w-prose text-ink-soft">
          {t("Tell us what happened, then we'll go through what to do, one step at a time, most urgent first. No sign-in, no AI. Your progress stays on this phone.")}
        </p>
        <noscript>
          <p className="card mt-4 border-2 border-danger p-4">
            {t("This page needs JavaScript to go one step at a time, and it's off or still loading. If money is moving right now, call your bank on the number on the back of your card. If anyone is in danger, call your local emergency number.")}
          </p>
        </noscript>
        <EmergencyFlow countries={countries} initial={initial} />
        {!caseId && <OfflineReady />}
      </main>
      <SiteFooter />
    </>
  );
}
