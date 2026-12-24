import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { getSession } from "@/lib/auth";
import { askPeopleFor } from "@/lib/people/repo";
import { pushPublicKey } from "@/lib/push/send";
import { PayFlow } from "./PayFlow";

export const metadata: Metadata = { title: "Before you pay · HoldLine" };

/** "I'm about to pay someone". Works for any bank in any country, without signing in and without AI. */
export default async function PayPage() {
  const people = await askPeopleFor((await getSession().catch(() => null))?.user.id);
  return (
    <>
      <SiteHeader translated />
      <main id="main" className="large-type mx-auto max-w-2xl px-4 pt-4">
        <PayFlow people={people} vapidKey={pushPublicKey()} />
      </main>
      <SiteFooter />
    </>
  );
}
