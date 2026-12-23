import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { NewCaseFlow } from "./NewCaseFlow";
import { aiState } from "@/lib/ai/availability";
import { caseSeed } from "@/lib/people/asks";

export const metadata: Metadata = { title: "What's happening?" };

export default async function NewCasePage({ searchParams }: { searchParams: Promise<{ ask?: string }> }) {
  const s = await getSession();
  if (!s) redirect("/start");
  const { ask } = await searchParams;
  // Only after the older person said yes on their own phone; otherwise the form starts empty.
  const seed = typeof ask === "string" && /^[0-9a-f-]{36}$/.test(ask) ? await caseSeed(ask, s.user.id) : null;
  const state = await aiState("private");
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-3xl px-4 pb-10 pt-6">
        <NewCaseFlow aiState={state} defaultRelativeName={s.user.name === "Guest" ? "" : s.user.name} seed={seed} />
      </main>
      <SiteFooter />
    </>
  );
}
