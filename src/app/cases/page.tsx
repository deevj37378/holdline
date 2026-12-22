import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";

export const metadata: Metadata = { title: "Your cases" };

export default async function CasesPage() {
  const s = await getSession();
  if (!s) redirect("/start");
  const isGuest = Boolean((s.user as { isAnonymous?: boolean | null }).isAnonymous);
  return (
    <>
      <SiteHeader right={<Link href="/account" className="font-semibold">{isGuest ? "Guest · save your work" : "Account"}</Link>} />
      <main id="main" className="mx-auto max-w-3xl px-4 pt-8">
        <h1 className="text-[1.9rem] font-bold">Your cases</h1>
        <div className="card mt-6 p-6">
          <p className="font-semibold">No cases yet.</p>
          <p className="mt-1 text-ink-soft">A case holds what the person has been told, the checks, and your plan for talking to them.</p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
