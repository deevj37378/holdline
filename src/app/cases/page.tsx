import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { listCases } from "@/lib/cases/repo";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";

export const metadata: Metadata = { title: "Your cases" };

export default async function CasesPage() {
  const s = await getSession();
  if (!s) redirect("/start");
  const isGuest = Boolean((s.user as { isAnonymous?: boolean | null }).isAnonymous);
  const cases = await listCases(s.user.id);
  return (
    <>
      <SiteHeader right={<Link href="/account" className="inline-flex min-h-12 items-center font-semibold">{isGuest ? "Guest · save your work" : "Account"}</Link>} />
      <main id="main" className="mx-auto max-w-3xl px-4 pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[1.9rem] font-bold">Your cases</h1>
          <Link href="/cases/new" className="btn btn-accent">Start a new case</Link>
        </div>
        {cases.length === 0 ? (
          <div className="card mt-6 p-6">
            <p className="font-semibold">No cases yet.</p>
            <p className="mt-1 text-ink-soft">A case holds what the person has been told, the checks, and your plan for talking to them.</p>
          </div>
        ) : (
          <ul className="mt-6 grid gap-3">
            {cases.map((c) => (
              <li key={c.id}>
                <Link href={`/cases/${c.id}`} className="card block p-5 no-underline hover:border-line">
                  {c.isSample && <span className="eyebrow text-accent">Sample case · </span>}
                  <span className="text-[1.2rem] font-bold">{c.title}</span>
                  <span className="block text-ink-soft">
                    Last activity {c.lastActivityAt.toISOString().slice(0, 10)} · {c.role === "owner" ? "You started this" : "You're helping"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
