import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { NewCaseFlow } from "./NewCaseFlow";
import { aiState } from "@/lib/ai/availability";

export const metadata: Metadata = { title: "What's happening?" };

export default async function NewCasePage() {
  const s = await getSession();
  if (!s) redirect("/start");
  const state = await aiState("private");
  const exampleOk = state === "private" && (await aiState("fictional")) === "ok";
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-3xl px-4 pb-10 pt-6">
        <NewCaseFlow aiState={state} exampleOk={exampleOk} defaultRelativeName={s.user.name === "Guest" ? "" : s.user.name} />
      </main>
      <SiteFooter />
    </>
  );
}
