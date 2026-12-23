import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { InstallGuide } from "./InstallGuide";

export const metadata: Metadata = { title: "Put HoldLine on your phone" };

export default function InstallPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto grid min-w-0 max-w-2xl gap-5 px-4 pt-6 [overflow-wrap:anywhere]">
        <h1 className="text-[2rem] font-bold leading-tight">Put HoldLine on your phone</h1>
        <p className="text-ink-soft">It gets an icon like an app, so it&apos;s one tap away when a message worries you. It&apos;s free and takes a minute.</p>
        <InstallGuide />
      </main>
      <SiteFooter />
    </>
  );
}
