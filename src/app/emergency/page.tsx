import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { EmergencyFlow } from "./EmergencyFlow";
import { PACKS, COUNTRY_CODES, type CountryCode } from "@/lib/emergency/packs";
import { getSession } from "@/lib/auth";
import { getCaseView } from "@/lib/cases/repo";
import type { PaymentMethod, When } from "@/lib/emergency/plan";

export const metadata: Metadata = { title: "Money is moving right now" };

const FROM_CLAIM_METHOD: Record<string, PaymentMethod> = {
  bank_transfer: "bank_transfer",
  card: "card",
  cash: "cash_or_courier",
  gift_card: "gift_card",
  crypto: "crypto",
  wire: "money_transfer_service",
};

/** Works with no sign-in and no AI. With ?case=, it pre-fills what the case already knows. */
export default async function EmergencyPage({ searchParams }: { searchParams: Promise<{ case?: string }> }) {
  const { case: caseId } = await searchParams;
  const countries = Object.values(PACKS).map((p) => ({ code: p!.code, name: p!.name, emergencyPhone: p!.emergencyNumber?.phone, emergencyNote: p!.emergencyNote }));
  let initial: { country?: CountryCode; method?: PaymentMethod; when?: When; caller?: "self" | "relative" } = {};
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
        if (v.payments.some((p) => p.status === "planned")) initial.when = "about_to_pay";
      }
    } catch {
      initial = {}; // Emergency mode never fails because of a case lookup.
    }
  }
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-3xl px-4 pb-10 pt-6">
        {back && (
          <Link href={back.href} className="mb-3 inline-flex min-h-12 items-center font-semibold">
            ← Back to {back.name}&apos;s case
          </Link>
        )}
        <h1 className="text-[1.9rem] font-bold leading-tight">Money is moving right now</h1>
        <p className="mt-2 max-w-prose text-ink-soft">
          Four quick questions, then a list of what to do, in order. Nothing here uses AI and nothing is saved.
        </p>
        <EmergencyFlow countries={countries} initial={initial} />
      </main>
      <SiteFooter />
    </>
  );
}
