import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { NotFoundError } from "@/lib/cases/access";
import { getCaseView } from "@/lib/cases/repo";
import { buildRecoveryFile } from "@/lib/recovery";
import { getPack, COUNTRY_CODES, type CountryCode } from "@/lib/emergency/packs";
import { SiteHeader } from "@/components/SiteHeader";
import { PrintButton } from "@/components/PrintButton";
import { CopyButton } from "@/components/CopyButton";
import { LogoMark } from "@/components/Logo";
import { HelpStepsTaken } from "@/components/HelpStepsTaken";

export const metadata: Metadata = { title: "Recovery file", robots: { index: false } };

export default async function RecoveryPage({ params }: { params: Promise<{ id: string }> }) {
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
  const c = v.case;
  const f = buildRecoveryFile({ personName: c.personName, orgs: v.orgs, payments: v.payments, claims: v.claims, accounts: v.accounts, events: v.events, bankContacted: c.bankContacted });
  const pack = c.country && (COUNTRY_CODES as readonly string[]).includes(c.country) ? getPack(c.country as CountryCode) : undefined;

  return (
    <>
      <SiteHeader caseId={id} right={<Link href={`/cases/${id}`} className="inline-flex min-h-12 items-center font-semibold">Back to the case</Link>} />
      <main id="main" className="mx-auto max-w-3xl px-4 pb-10 pt-6 print:max-w-none print:p-0">
        <div className="no-print mb-4 grid gap-2">
          <p className="text-ink-soft">For the bank and the police. Built from what&apos;s recorded in the case; nothing is added. Check it before you share it.</p>
          <div className="flex flex-wrap items-center gap-3">
            <PrintButton label="Print or save as PDF" />
          </div>
        </div>
        <article className="card grid grid-cols-[minmax(0,1fr)] gap-6 p-4 sm:p-6 print:border-0 print:p-0">
          <header className="flex items-center gap-3 border-b border-rule pb-3">
            <LogoMark className="h-8 w-8" />
            <div>
              <h1 className="text-[1.6rem] font-bold">Recovery file: {c.personName}</h1>
              <p className="text-[0.9rem] text-ink-faint">Prepared {new Date().toISOString().slice(0, 10)}</p>
            </div>
          </header>

          <section>
            <h2 className="text-[1.2rem] font-bold">Payments</h2>
            {f.payments.length === 0 ? (
              <p className="mt-1">No payments recorded.</p>
            ) : (
              <>
              <ul className="mt-2 grid gap-2 sm:hidden print:hidden">
                {f.payments.map((p, i) => (
                  <li key={i} className="rounded-lg bg-sunk p-3">
                    <p className="font-bold">{p.status}: {p.amount}</p>
                    <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-[0.95rem]">
                      <dt className="font-semibold">To</dt><dd>{p.to}</dd>
                      <dt className="font-semibold">How</dt><dd>{p.how}</dd>
                      <dt className="font-semibold">When</dt><dd>{p.when}</dd>
                    </dl>
                  </li>
                ))}
              </ul>
              <div className="mt-2 hidden overflow-x-auto sm:block print:block" tabIndex={0} role="region" aria-label="Table (scrolls sideways)">
                <table className="w-full min-w-[32rem] border-collapse text-left text-[0.95rem]">
                  <thead>
                    <tr className="border-b border-line">
                      {["Status", "Amount", "To", "How", "When"].map((h) => <th key={h} scope="col" className="py-1 pr-3">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {f.payments.map((p, i) => (
                      <tr key={i} className="border-b border-rule">
                        <td className="py-1 pr-3">{p.status}</td>
                        <td className="py-1 pr-3">{p.amount}</td>
                        <td className="py-1 pr-3">{p.to}</td>
                        <td className="py-1 pr-3">{p.how}</td>
                        <td className="py-1 pr-3">{p.when}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </section>

          <section>
            <h2 className="text-[1.2rem] font-bold">Timeline</h2>
            <p className="text-[0.9rem] text-ink-faint">In the order things were added to the case, with the dates people gave.</p>
            <ol className="mt-2 grid gap-1">
              {f.timeline.map((t, i) => (
                <li key={i}><span className="font-semibold">{t.when}:</span> {t.what}</li>
              ))}
            </ol>
          </section>

          <HelpStepsTaken />

          <section>
            <h2 className="text-[1.2rem] font-bold">Evidence to keep</h2>
            <ul className="mt-2 grid list-disc gap-1 pl-6">{f.evidence.map((e) => <li key={e}>{e}</li>)}</ul>
          </section>

          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[1.2rem] font-bold">Draft report</h2>
              <span className="no-print"><CopyButton text={f.draftReport} label="Copy the draft" /></span>
            </div>
            <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-sunk p-3 font-sans text-[0.95rem]">{f.draftReport}</pre>
            <p className="mt-1 text-[0.9rem] text-ink-faint">Written by code from the case, not by AI. Fill in the parts in [brackets], and edit it in your own words before you send it.</p>
          </section>

          {f.gaps.length > 0 && (
            <section>
              <h2 className="text-[1.2rem] font-bold">Not known yet</h2>
              <ul className="mt-2 grid list-disc gap-1 pl-6">{f.gaps.map((g) => <li key={g}>{g}</li>)}</ul>
            </section>
          )}

          {pack && (
            <section>
              <h2 className="text-[1.2rem] font-bold">Where to report in {pack.name}</h2>
              <ul className="mt-2 grid gap-1">
                {pack.report.map((r) => (
                  <li key={r.id}>
                    {r.label}
                    {r.phone ? `: ${r.phone}` : ""}
                    {r.url ? ` · ${r.url}` : ""}
                    <span className="text-[0.85rem] text-ink-faint"> (source: {r.source.title}, checked {r.source.checkedOn})</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="text-[0.85rem] text-ink-faint">HoldLine · Not legal, medical or financial advice. If anyone is in danger, call your local emergency number.</p>
        </article>
      </main>
    </>
  );
}
