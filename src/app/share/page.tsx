import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { getSession } from "@/lib/auth";
import { askPeopleFor } from "@/lib/people/repo";
import { ShareInbox } from "./ShareInbox";

export const metadata: Metadata = { title: "Check what you shared", robots: { index: false } };

/**
 * Android's share sheet POSTs here. The service worker keeps it on the phone and this page reads it there,
 * so the shared text never reaches the server or a web address. Nothing is checked until they press Check.
 */
export default async function SharePage({ searchParams }: { searchParams: Promise<{ paste?: string }> }) {
  const paste = (await searchParams).paste === "1";
  const people = await askPeopleFor((await getSession().catch(() => null))?.user.id);
  return (
    <>
      <SiteHeader translated />
      <main id="main" className="large-type mx-auto max-w-2xl px-4 pt-6">
        <ShareInbox people={people} paste={paste} />
      </main>
      <SiteFooter />
    </>
  );
}
