import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { ProtectFlow } from "./ProtectFlow";
import { getSession } from "@/lib/auth";
import { getProtect } from "@/lib/protect/repo";
import { askPeopleFor } from "@/lib/people/repo";
import { pushPublicKey } from "@/lib/push/send";

export const metadata: Metadata = { title: "Protect" };

export default async function ProtectPage() {
  const s = await getSession().catch(() => null);
  // Anyone with a session (a guest device too) can keep progress on their account.
  const signedIn = s?.user.id;
  const saved = signedIn ? await getProtect(signedIn).catch(() => null) : null;
  const account = signedIn
    ? { progress: saved?.progress ?? null, shared: saved?.shared ?? false, checkIn: saved?.checkIn ?? false, hasPeople: (await askPeopleFor(signedIn)).length > 0 }
    : null;
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto grid max-w-2xl gap-6 px-4 pt-8">
        <h1 className="text-[2rem] font-bold leading-tight">Protect me</h1>
        <ProtectFlow account={account} vapidKey={pushPublicKey()} />
      </main>
      <SiteFooter />
    </>
  );
}
