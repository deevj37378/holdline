import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { NewCaseFlow } from "./NewCaseFlow";
import { aiConfigured } from "@/lib/ai/config";
import { capReached } from "@/lib/ai/guard";

export const metadata: Metadata = { title: "What's happening?" };

export default async function NewCasePage() {
  const s = await getSession();
  if (!s) redirect("/start");
  const aiState = !aiConfigured() ? "unavailable" : (await capReached()) ? "cap" : "ok";
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-3xl px-4 pb-10 pt-6">
        <NewCaseFlow aiState={aiState} defaultRelativeName={s.user.name === "Guest" ? "" : s.user.name} />
      </main>
      <SiteFooter />
    </>
  );
}
