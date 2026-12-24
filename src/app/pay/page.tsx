import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { getSession } from "@/lib/auth";
import { askPeopleFor } from "@/lib/people/repo";
import { pushPublicKey } from "@/lib/push/send";
import { getT } from "@/lib/i18n/server";
import { PayFlow } from "./PayFlow";

export const metadata: Metadata = { title: "Before you pay" };

/** "I'm about to pay someone". Works for any bank in any country, without signing in and without AI. */
export default async function PayPage() {
  const people = await askPeopleFor((await getSession().catch(() => null))?.user.id);
  const { t } = await getT();
  return (
    <>
      <SiteHeader translated />
      <main id="main" className="large-type mx-auto max-w-2xl px-4 pt-4">
        <noscript>
          <p className="card mt-4 border-2 border-danger p-4">
            {t("This page needs JavaScript to go one step at a time, and it's off or still loading. If money is moving right now, call your bank on the number on the back of your card. If anyone is in danger, call your local emergency number.")}
          </p>
        </noscript>
        <PayFlow people={people} vapidKey={pushPublicKey()} />
      </main>
      <SiteFooter />
    </>
  );
}
