import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { NotFoundError } from "@/lib/cases/access";
import { getCaseView } from "@/lib/cases/repo";
import { db, schema } from "@/db";
import { debrief } from "@/lib/rehearsal/repo";
import { buildCallCard } from "@/lib/rehearsal/call-card";
import { SiteHeader } from "@/components/SiteHeader";
import { PrintButton } from "@/components/PrintButton";
import { LogoMark } from "@/components/Logo";

export const metadata: Metadata = { title: "Call card", robots: { index: false } };

export default async function CallCardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  if (!s) redirect("/start");
  let v;
  try {
    v = await getCaseView(id, s.user.id);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  const rs = await db.select().from(schema.rehearsal).where(eq(schema.rehearsal.caseId, id)).orderBy(desc(schema.rehearsal.createdAt)).limit(10);
  const allTurns = rs.length
    ? await db.select().from(schema.rehearsalTurn).where(inArray(schema.rehearsalTurn.rehearsalId, rs.map((r) => r.id))).orderBy(asc(schema.rehearsalTurn.idx))
    : [];
  const lines = rs.flatMap((r) => debrief(r, allTurns.filter((t) => t.rehearsalId === r.id)).lines);
  const name = v.case.personName;
  const card = buildCallCard({
    name,
    lines,
    orgName: v.orgs.find((o) => o.orgType === "bank" || o.orgType === "police" || o.orgType === "government")?.name ?? v.orgs[0]?.name ?? null,
    claims: v.claims.map((c) => ({ ...c, checks: v.checks.filter((k) => k.claimId === c.id) })),
  });

  return (
    <>
      <SiteHeader caseId={id} right={<Link href={`/cases/${id}`} className="inline-flex min-h-12 items-center font-semibold">Back to the case</Link>} />
      <main id="main" className="mx-auto max-w-2xl px-4 pb-10 pt-6 print:max-w-none print:p-0">
        <div className="no-print mb-4 flex flex-wrap items-center gap-3">
          <PrintButton />
          <Link href={`/cases/${id}/rehearse`} className="inline-flex min-h-12 items-center font-semibold">Practise again</Link>
        </div>
        <article className="card p-6 print:border-0 print:p-0">
          <header className="flex items-center gap-3 border-b border-rule pb-3">
            <LogoMark className="h-8 w-8" />
            <h1 className="text-[1.6rem] font-bold">Talking to {name}</h1>
          </header>
          <Block title="Start with">
            <p className="text-[1.15rem]">&ldquo;{card.opening.text}&rdquo;</p>
            {card.opening.fromPractice && <Note>From your practice.</Note>}
          </Block>
          <Block title="Three questions to ask">
            <ol className="grid list-decimal gap-1 pl-6">
              {card.questions.map((q) => (
                <li key={q.text}>
                  {q.text}
                  {q.fromPractice && <Note> (from your practice)</Note>}
                </li>
              ))}
            </ol>
            <Note>Then listen. Repeat back what you hear.</Note>
          </Block>
          <Block title="One thing to check together">
            <p>{card.checkTogether}</p>
          </Block>
          <Block title="Try not to say">
            <ul className="grid list-disc gap-1 pl-6">
              {card.avoid.map((a) => (
                <li key={a.text}>{a.text}</li>
              ))}
            </ul>
          </Block>
          <Block title="What to ask for">
            <p className="font-semibold">{card.askFor}</p>
          </Block>
          <p className="mt-6 text-[0.85rem] text-ink-faint">
            HoldLine · Not legal, medical or financial advice. If anyone is in danger, call your local emergency number.
          </p>
        </article>
      </main>
    </>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5 break-inside-avoid">
      <h2 className="eyebrow mb-1">{title}</h2>
      {children}
    </section>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <span className="text-[0.85rem] text-ink-faint">{children}</span>;
}
