import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { EmergencyFlow } from "./EmergencyFlow";
import { PACKS } from "@/lib/emergency/packs";

export const metadata: Metadata = { title: "Money is moving right now" };

export default function EmergencyPage() {
  const countries = Object.values(PACKS).map((p) => ({ code: p!.code, name: p!.name }));
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-3xl px-4 pb-10 pt-6">
        <h1 className="text-[1.9rem] font-bold leading-tight">Money is moving right now</h1>
        <p className="mt-2 max-w-prose text-ink-soft">
          Four quick questions, then a list of what to do, in order. Nothing here uses AI and nothing is saved.
        </p>
        <EmergencyFlow countries={countries} />
      </main>
      <SiteFooter />
    </>
  );
}
