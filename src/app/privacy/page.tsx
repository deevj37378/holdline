import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-prose px-4 pt-8">
        <h1 className="text-[1.9rem] font-bold">Privacy</h1>
        <p className="mt-3 text-ink-soft">This page is being completed. The full version will name the AI provider and its retention terms.</p>
        <h2 className="mt-6 text-[1.3rem] font-bold">Emergency mode</h2>
        <p className="mt-2">Emergency mode runs entirely in your browser. Nothing you choose there is sent to us or saved.</p>
      </main>
      <SiteFooter />
    </>
  );
}
