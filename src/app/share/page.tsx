import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { getSession } from "@/lib/auth";
import { askPeopleFor } from "@/lib/people/repo";
import { Checker } from "../check/Checker";

export const metadata: Metadata = { title: "Check what you shared", robots: { index: false } };

/** Android's share sheet sends text and links here. Nothing is checked until the person presses Check. */
export default async function SharePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const people = await askPeopleFor((await getSession().catch(() => null))?.user.id);
  const pick = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : "");
  const text = [pick("title"), pick("text"), pick("url")].filter((x, i, all) => x && all.indexOf(x) === i).join("\n").slice(0, 10_000);
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto max-w-2xl px-4 pt-6">
        <p className="mb-4 text-[1.1rem] text-ink-soft">You shared this with HoldLine. Press Check when you&apos;re ready.</p>
        <Checker initialText={text} people={people} />
      </main>
      <SiteFooter />
    </>
  );
}
