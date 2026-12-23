import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { NotFoundError } from "@/lib/cases/access";
import { getCaseView } from "@/lib/cases/repo";
import { buildCallCard } from "@/lib/talk/call-card";
import { BITDEFENDER } from "@/lib/talk/sources";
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
  const name = v.case.personName;
  const card = buildCallCard({
    name,
    orgName: v.orgs.find((o) => o.orgType === "bank" || o.orgType === "police" || o.orgType === "government")?.name ?? v.orgs[0]?.name ?? null,
    claims: v.claims.map((c) => ({ ...c, checks: v.checks.filter((k) => k.claimId === c.id) })),
  });

  return (
    <>
      <SiteHeader caseId={id} right={<Link href={`/cases/${id}`} className="inline-flex min-h-12 items-center font-semibold">Back to the case</Link>} />
      <main id="main" className="mx-auto max-w-2xl px-4 pb-10 pt-6 print:max-w-none print:p-0">
        <div className="no-print mb-4 flex flex-wrap items-center gap-3">
          <PrintButton />
        </div>
        <article className="card p-6 print:border-0 print:p-0">
          <header className="flex items-center gap-3 border-b border-rule pb-3">
            <LogoMark className="h-8 w-8" />
            <h1 className="text-[1.6rem] font-bold">Talking to {name}</h1>
          </header>
          <Block title="Start with">
            <p className="text-[1.15rem]">&ldquo;{card.opening}&rdquo;</p>
          </Block>
          <Block title="Three questions to ask">
            <ol className="grid list-decimal gap-1 pl-6">
              {card.questions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ol>
            <Note>Then listen. Repeat back what you hear.</Note>
          </Block>
          <Block title="One thing to check together">
            <p>{card.checkTogether}</p>
          </Block>
          <Block title="What tends to help">
            <ul className="grid gap-2">
              {card.try.map((t) => (
                <li key={t.label}>
                  <span className="font-semibold">{t.label}.</span> {t.describe} <span className="text-ink-soft">For example: &ldquo;{t.example}&rdquo;</span>
                </li>
              ))}
            </ul>
          </Block>
          <Block title="Try not to">
            <ul className="grid gap-2">
              {card.avoid.map((t) => (
                <li key={t.label}>
                  <span className="font-semibold">{t.label}.</span> {t.describe} <span className="text-ink-soft">For example: &ldquo;{t.example}&rdquo;</span>
                </li>
              ))}
            </ul>
          </Block>
          <Block title="What to ask for">
            <p className="font-semibold">{card.askFor}</p>
          </Block>
          <p className="mt-6 text-[0.85rem] text-ink-faint">
            Based on practitioner advice, not trial evidence: {BITDEFENDER.publisher}, &ldquo;{BITDEFENDER.title}&rdquo;, {BITDEFENDER.date} (read {BITDEFENDER.checkedOn}). Some points are HoldLine&apos;s own additions.
          </p>
          <p className="mt-2 text-[0.85rem] text-ink-faint">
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
