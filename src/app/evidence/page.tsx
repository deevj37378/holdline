import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";

export const metadata: Metadata = { title: "How well does it work?" };

export default function EvidencePage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-prose px-4 pt-8">
        <h1 className="text-[1.9rem] font-bold">How well does it work?</h1>
        <p className="mt-3">
          No evaluation has been run yet. This page will be generated from committed result files, and will show failures as
          clearly as successes.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
