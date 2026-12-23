import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { listCases } from "@/lib/cases/repo";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";

export const metadata: Metadata = { title: "My people" };

export default async function PeoplePage() {
  const s = await getSession();
  const cases = s ? await listCases(s.user.id) : [];
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto grid max-w-2xl gap-6 px-4 pt-8">
        <h1 className="text-[2rem] font-bold leading-tight">My people</h1>

        <section aria-labelledby="help-h" className="card grid gap-3 p-5">
          <h2 id="help-h" className="text-[1.5rem] font-bold">Helping someone who won&apos;t believe it</h2>
          <p className="text-ink-soft">
            Put what they&apos;ve been told in one place, check what can be checked, ask the people named in the story, and plan one calm conversation.
          </p>
          {cases.length > 0 && (
            <ul className="grid gap-2">
              {cases.map((c) => (
                <li key={c.id}>
                  <Link href={`/cases/${c.id}`} className="card block p-4 no-underline hover:border-line">
                    <span className="font-bold">{c.title}</span>
                    <span className="block text-[1rem] text-ink-soft">{c.role === "owner" ? "You started this" : "You're helping"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link href={s ? "/cases/new" : "/start"} className="btn btn-primary btn-big justify-self-start">
            {cases.length ? "Start another" : "Start"}
          </Link>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
