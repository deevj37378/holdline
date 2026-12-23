import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { getCaseView } from "@/lib/cases/repo";
import { NotFoundError } from "@/lib/cases/access";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { HoldLine, HoldLineItem } from "@/components/HoldLine";
import { StatusBadge } from "@/components/StatusBadge";
import { nextStep } from "@/lib/next-step";
import { NOTHING_CONTRADICTS, type ClaimStatus } from "@/lib/checks/status";
import { METHOD_LABEL } from "@/lib/labels";
import type { ClaimPaymentMethod } from "@/lib/checks/process-rules";
import { addEventAction, deleteCaseAction, recheckClaimAction, updateFactsAction } from "../actions";
import { BreakGlyph } from "../new/DraftEditor";
import { defangText } from "@/lib/checks/domain";
import { listLinks } from "@/lib/share/repo";
import { caseDifferences } from "@/lib/story/repo";
import { DIFFER_NOTE, FACT_LABEL } from "@/lib/story/compare";
import { AskPerson, CheckTogetherMaker } from "./LinkMakers";
import { CallCheck } from "./CallCheck";
import { AddAccountForm, AddFactForm } from "./StoryForms";
import { revokeLinkAction } from "./share-actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { claimMisfits, messageMisfits, type Misfit } from "@/lib/cases/fit";

export const metadata: Metadata = { title: "Case", robots: { index: false } };

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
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
  const [links, differences] = await Promise.all([listLinks(c.id, s.user.id), caseDifferences(c.id)]);
  const live = (l: (typeof links)[number]) => l.state === "waiting";
  const askedClaims = new Set([...links.filter((l) => l.purpose === "people_check" && !l.revokedAt).map((l) => l.claimId), ...v.checks.filter((k) => k.kind === "people").map((k) => k.claimId)]);
  const peopleToAsk = v.claims.filter((x) => x.namedPerson && !askedClaims.has(x.id)).length;
  const accountLabel = (id: string) => {
    const a = v.accounts.find((x) => x.id === id);
    if (!a) return "An account";
    return `${a.kind === "message" ? "Message" : a.kind === "shared_by_person" ? `What ${a.givenBy} shared (through a link)` : `What ${a.givenBy} said`}${a.givenTo ? ` ${a.kind === "shared_by_person" ? "with" : "to"} ${a.givenTo}` : ""}${a.occurredOn ? `, ${a.occurredOn}` : ""}`;
  };
  // Mark the later of each pair of differing accounts, where the line breaks.
  const created = new Map(v.accounts.map((a) => [a.id, a.createdAt.getTime()]));
  const laterInDiff = new Set(differences.map((d) => ((created.get(d.a.accountId) ?? 0) > (created.get(d.b.accountId) ?? 0) ? d.a.accountId : d.b.accountId)));
  const step = nextStep(
    {
      dangerToLife: c.dangerToLife,
      moneyMovingNow: c.moneyMovingNow,
      bankContacted: c.bankContacted as "yes" | "no" | "unknown",
      anyPaymentMadeOrPlanned: v.payments.length > 0 || c.moneyStatus === "sent" || c.moneyStatus === "planned",
      plannedPayment: v.payments.some((p) => p.status === "planned") || c.moneyStatus === "planned",
      unansweredPeopleChecks: links.filter((l) => l.purpose === "people_check" && live(l)).length,
      peopleToAsk,
      askClaimId: v.claims.find((x) => x.namedPerson && !askedClaims.has(x.id))?.id ?? null,
      talkHad: Boolean(c.talkHadAt),
    },
    c.id,
  );
  const misfitsFor = (a: (typeof v.accounts)[number]): Misfit[] => {
    const all = [...(a.kind === "message" ? messageMisfits(a.text) : []), ...v.claims.filter((c) => c.accountId === a.id).flatMap((c) => claimMisfits(c, a.text))];
    // One reason per quote: a code rule and the matching pattern often point at the same words.
    const seen = new Set<string>();
    const norm = (q: string) => q.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    // Words a claim card below already marks "Doesn't match" aren't repeated here.
    for (const c of v.claims) if (c.accountId === a.id && c.status === "contradicted") seen.add(`stop|${norm(c.quote)}`);
    const key = (m: Misfit) => `${m.result}|${m.quote.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`;
    return all.filter((m) => !seen.has(m.why) && !seen.has(key(m)) && seen.add(m.why) && seen.add(key(m))).sort((x, y) => (x.result === y.result ? 0 : x.result === "stop" ? -1 : 1));
  };
  const anyContradicted = v.claims.some((x) => x.status === "contradicted") || v.accounts.some((a) => misfitsFor(a).some((m) => m.result === "stop"));
  const warnings = [...new Set(v.accounts.flatMap((a) => a.injectionWarnings))];

  type Item =
    | { kind: "account"; at: Date; a: (typeof v.accounts)[number] }
    | { kind: "event"; at: Date; e: (typeof v.events)[number] };
  const items: Item[] = [
    ...v.accounts.map((a) => ({ kind: "account" as const, at: a.createdAt, a })),
    ...v.events.map((e) => ({ kind: "event" as const, at: e.createdAt, e })),
  ].sort((x, y) => x.at.getTime() - y.at.getTime());

  return (
    <>
      <SiteHeader caseId={c.id} right={<Link href="/cases" className="inline-flex min-h-12 items-center font-semibold">Your cases</Link>} />
      <main id="main" className="mx-auto grid max-w-3xl gap-8 px-4 pb-10 pt-6">
        <div>
          <h1 className="text-[1.9rem] font-bold leading-tight">{c.title}</h1>
          <p className="text-ink-soft">
            {v.claims.length} claim{v.claims.length === 1 ? "" : "s"} · {v.payments.length} payment{v.payments.length === 1 ? "" : "s"} · You&apos;re the {v.access.role}
          </p>
        </div>

        <section aria-labelledby="next-h" className="card border-2 border-accent bg-accent-bg p-5">
          <p className="eyebrow text-accent" id="next-h">Next step</p>
          <h2 className="mt-1 text-[1.4rem] font-bold">{step.title}</h2>
          <p className="mt-1">
            <span className="font-semibold">Why this? </span>
            {step.why}
          </p>
          <Link href={step.action.href} className="btn btn-accent mt-4">
            {step.action.label}
          </Link>
        </section>

        <nav aria-label="Case tools" className="flex flex-wrap gap-3">
          <Link href={`/cases/${c.id}/call-card`} className="btn btn-quiet">Call card</Link>
          <Link href={`/cases/${c.id}/circle`} className="btn btn-quiet">Family helpers ({v.members.length})</Link>
          <Link href={`/cases/${c.id}/recovery`} className="btn btn-quiet">Recovery file</Link>
        </nav>

        {warnings.length > 0 && (
          <section className="card border-2 border-differ bg-differ-bg p-4" aria-label="Warning signs in the messages">
            <h2 className="flex items-center gap-2 font-bold text-differ"><BreakGlyph /> Something in these messages is written for a computer, not a person</h2>
            <ul className="mt-2 grid list-disc gap-1 pl-6">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          </section>
        )}

        {differences.length > 0 && (
          <section aria-labelledby="diff-h" className="grid gap-3">
            <h2 id="diff-h" className="flex items-center gap-2 text-[1.3rem] font-bold text-differ"><BreakGlyph /> These accounts differ</h2>
            <p>{DIFFER_NOTE}</p>
            <ul className="grid gap-3">
              {differences.map((d, i) => (
                <li key={i} className="card border-2 border-differ bg-differ-bg p-4">
                  <p className="font-bold">{FACT_LABEL[d.field]}</p>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {[d.a, d.b].map((f, j) => (
                      <figure key={j} className="rounded-lg bg-surface p-3">
                        <figcaption className="text-[0.9rem] text-ink-faint">{accountLabel(f.accountId)}</figcaption>
                        <blockquote className="mt-1 italic">&ldquo;{defangText(f.quote)}&rdquo;</blockquote>
                      </figure>
                    ))}
                  </div>
                  <p className="mt-2 text-[0.95rem]">A gentle question to ask: &ldquo;I&apos;ve got a bit muddled. Is it {d.a.value} or {d.b.value}? Can you help me understand?&rdquo;</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="tl-h" id="claims">
          <h2 id="tl-h" className="text-[1.5rem] font-bold">What was said, and when</h2>
          {!anyContradicted && v.claims.length > 0 && <p className="mt-1 font-semibold">{NOTHING_CONTRADICTS}</p>}
          <div className="mt-4">
            {items.length === 0 ? (
              <p className="card p-4 text-ink-soft">Nothing on the timeline yet.</p>
            ) : (
              <HoldLine label="Timeline">
                {items.map((it) =>
                  it.kind === "event" ? (
                    <HoldLineItem key={it.e.id} node="event">
                      <p className="text-[0.9rem] text-ink-faint">{it.e.occurredOn ?? it.e.createdAt.toISOString().slice(0, 10)}</p>
                      <p className="whitespace-pre-line">{it.e.text}</p>
                    </HoldLineItem>
                  ) : (
                    <AccountItems key={it.a.id} a={it.a} v={v} caseId={c.id} me={v.access.displayName} broken={laterInDiff.has(it.a.id)} misfits={misfitsFor(it.a)} />
                  ),
                )}
                {v.payments
                  .filter((p) => !p.accountId)
                  .map((p) => (
                    <PaymentItem key={p.id} p={p} />
                  ))}
              </HoldLine>
            )}
          </div>
        </section>

        {c.gaps.length > 0 && (
          <section aria-labelledby="gaps-h">
            <h2 id="gaps-h" className="text-[1.3rem] font-bold">What we don&apos;t know yet</h2>
            <ul className="mt-2 grid list-disc gap-1 pl-6">{c.gaps.map((g) => <li key={g}>{g}</li>)}</ul>
          </section>
        )}

        <section aria-labelledby="together-h" className="card p-5">
          <h2 id="together-h" className="text-[1.2rem] font-bold">Check it together with {c.personName}</h2>
          <p className="mt-1">
            A link for {c.personName} with a few calm questions in large type. They decide what, if anything, to share with you. The link never shows the case, and it starts by asking whether anyone is watching their screen.
          </p>
          <div className="mt-3"><CheckTogetherMaker caseId={c.id} name={c.personName} /></div>
        </section>

        <details id="facts" open={c.moneyStatus === "unknown"} className="fold card p-5" aria-labelledby="facts-h">
          <summary><h2 id="facts-h" className="text-[1.2rem] font-bold">A few facts only you can tell us</h2></summary>
          <form key={`${c.moneyStatus}-${c.bankContacted}-${Boolean(c.talkHadAt)}`} action={updateFactsAction.bind(null, c.id)} className="mt-3 grid gap-4">
            <fieldset>
              <legend className="font-semibold">Has any money gone, or is a payment planned?</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {([["sent", "Money has gone"], ["planned", "A payment is planned"], ["none", "No"], ["unknown", "Don't know"]] as const).map(([v2, l]) => (
                  <label key={v2} className="choice">
                    <input type="radio" name="moneyStatus" value={v2} defaultChecked={c.moneyStatus === v2} className="h-5 w-5 shrink-0" />
                    {l}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="font-semibold">Has the bank been told?</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {(["yes", "no", "unknown"] as const).map((b) => (
                  <label key={b} className="choice">
                    <input type="radio" name="bankContacted" value={b} defaultChecked={c.bankContacted === b} className="h-5 w-5" />
                    {b === "yes" ? "Yes" : b === "no" ? "No" : "Don't know"}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="font-semibold">Have you had the conversation yet?</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                <label className="choice"><input type="radio" name="talkHad" value="yes" defaultChecked={Boolean(c.talkHadAt)} className="h-5 w-5" />Yes</label>
                <label className="choice"><input type="radio" name="talkHad" value="no" defaultChecked={!c.talkHadAt} className="h-5 w-5" />Not yet</label>
              </div>
            </fieldset>
            <button className="btn btn-primary justify-self-start">Save these facts</button>
          </form>
        </details>

        {links.length > 0 && (
        <details className="fold card p-5" aria-labelledby="links-h">
          <summary><h2 id="links-h" className="text-[1.2rem] font-bold">Links you&apos;ve sent</h2></summary>
            <ul className="mt-2 grid gap-2">
              {links.map((l) => (
                <li key={l.id} className="card flex flex-wrap items-center justify-between gap-3 p-3">
                  <div>
                    <p className="font-semibold">
                      {l.purpose === "people_check" ? "Question" : l.purpose === "check_together" ? "Check it together" : "Helper invite"} for {l.recipientName}
                    </p>
                    <p className="text-[0.92rem] text-ink-soft">
                      {l.revokedAt ? "Turned off" : l.usedAt ? `Used ${l.usedAt.toISOString().slice(0, 10)}${l.answer && l.purpose === "people_check" ? ` · answer: ${l.answer === "yes" ? "yes" : l.answer === "no" ? "no" : "asked for a call"}` : ""}` : l.state === "expired" ? "Expired" : `Waiting · works until ${l.expiresAt.toISOString().slice(0, 10)}`}
                    </p>
                  </div>
                  {live(l) && (
                    <form action={revokeLinkAction.bind(null, c.id, l.id)}>
                      <ConfirmButton confirm={`Turn off this link? ${l.recipientName} will see “This link isn't working”.`}>Turn off</ConfirmButton>
                    </form>
                  )}
                </li>
              ))}
            </ul>
        </details>
        )}

        <details id="add-account" className="fold card p-5" aria-labelledby="acc-h">
          <summary><h2 id="acc-h" className="text-[1.2rem] font-bold">Add another account of the story</h2></summary>
          <p className="mt-1 text-ink-soft">What {c.personName} told someone else, or a new message. HoldLine compares details like who the money goes to and why, and shows where accounts differ.</p>
          <AddAccountForm caseId={c.id} personName={c.personName} />
          <AddFactForm caseId={c.id} accounts={v.accounts.map((a) => ({ id: a.id, label: accountLabel(a.id) }))} />
        </details>

        <details id="add-event" open={step.id === "follow_up"} className="fold card p-5" aria-labelledby="add-h">
          <summary><h2 id="add-h" className="text-[1.2rem] font-bold">Add something that happened</h2></summary>
          <form action={addEventAction.bind(null, c.id)} className="mt-3 grid gap-3">
            <label className="grid gap-1">
              <span className="font-semibold">What happened</span>
              <textarea name="text" required maxLength={1000} rows={3} className="field" placeholder="e.g. I called Mum and she hung up when I said scam." />
            </label>
            <label className="grid gap-1">
              <span className="font-semibold">When (optional)</span>
              <input name="occurredOn" maxLength={60} className="field" placeholder="e.g. Tuesday evening" />
            </label>
            <button className="btn btn-primary justify-self-start">Add to the timeline</button>
          </form>
        </details>

        <details className="fold card p-5" aria-labelledby="act-h">
          <summary><h2 id="act-h" className="text-[1.2rem] font-bold">Activity</h2></summary>
          <ul className="mt-2 grid gap-1 text-[0.95rem] text-ink-soft">
            {v.activity.map((a) => (
              <li key={a.id}>
                {a.at.toISOString().slice(0, 16).replace("T", " ")} · {a.actorName}: {a.action}
              </li>
            ))}
          </ul>
        </details>

        {v.access.role === "owner" && (
          <details className="card border-rule p-5">
            <summary className="cursor-pointer font-bold">Case settings</summary>
            <h2 id="del-h" className="mt-4 text-[1.2rem] font-bold">Delete this case</h2>
            <p className="mt-1 text-ink-soft">This removes everything in it for everyone, straight away. It can&apos;t be undone. Cases are also deleted automatically 90 days after the last activity.</p>
            <form action={deleteCaseAction.bind(null, c.id)} className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <label className="grid gap-1">
                <span className="font-semibold">Type &quot;delete&quot; to confirm</span>
                <input name="confirm" className="field" autoComplete="off" pattern="delete" required />
              </label>
              <button className="btn btn-quiet border-danger text-danger">Delete everything</button>
            </form>
          </details>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

type View = Awaited<ReturnType<typeof getCaseView>>;

function AccountItems({ a, v, caseId, me, broken, misfits }: { a: View["accounts"][number]; v: View; caseId: string; me: string; broken: boolean; misfits: Misfit[] }) {
  const claims = v.claims.filter((c) => c.accountId === a.id);
  const payments = v.payments.filter((p) => p.accountId === a.id);
  const kindLabel =
    a.kind === "message"
      ? `Message ${a.givenTo ?? "they"} received`
      : a.kind === "shared_by_person"
        ? `What ${a.givenBy} shared through a link (a link can't prove who typed it)`
        : a.givenTo
          ? `What ${a.givenBy} told ${a.givenTo}`
          : `Notes by ${a.givenBy}`;
  return (
    <>
      <HoldLineItem node={broken ? "differ" : "said"} broken={broken}>
        {broken && <p className="mb-1 flex items-center gap-1 text-[0.9rem] font-semibold text-differ"><BreakGlyph /> Differs from an earlier account. <a href="#diff-h" className="underline">See how</a></p>}
        <p className="text-[0.9rem] text-ink-faint">
          {kindLabel}
          {a.kind === "message" && a.givenBy !== "The sender" ? ` · from ${a.givenBy}` : ""}
          {a.occurredOn ? ` · ${a.occurredOn}` : ""}
        </p>
        <details className="mt-1">
          <summary className="cursor-pointer font-semibold">Show the full text</summary>
          <p className="mt-2 whitespace-pre-line rounded-lg bg-sunk p-3 text-[0.95rem]">{defangText(a.text)}</p>
        </details>
        {misfits.length > 0 && (
          <div className={`mt-3 grid gap-2 rounded-lg border-2 p-3 ${misfits.some((m) => m.result === "stop") ? "border-danger" : "border-line"}`}>
            <p className="font-bold">What doesn&apos;t fit, and why</p>
            <ul className="grid gap-3">
              {misfits.map((m) => (
                <li key={m.why}>
                  <p className={m.result === "stop" ? "font-semibold text-danger" : "font-semibold"}>
                    {m.result === "stop" ? "■ " : "▲ "}
                    {m.why}
                  </p>
                  <blockquote className="mt-1 break-words rounded bg-sunk p-2 text-[0.95rem] italic">&ldquo;{defangText(m.quote)}&rdquo;</blockquote>
                  {m.source && (
                    <p className="mt-1 text-[0.85rem] text-ink-faint">
                      Source:{" "}
                      <a href={m.source.url} target="_blank" rel="noopener noreferrer">
                        {m.source.publisher}: {m.source.title}
                      </a>{" "}
                      (checked {m.source.checkedOn})
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {claims.length > 0 && (
          <ul className="mt-3 grid gap-3">
            {claims.map((cl) => (
              <ClaimCard key={cl.id} cl={cl} checks={v.checks.filter((k) => k.claimId === cl.id)} caseId={caseId} me={me} personName={v.case.personName} />
            ))}
          </ul>
        )}
      </HoldLineItem>
      {payments.map((p) => (
        <PaymentItem key={p.id} p={p} />
      ))}
    </>
  );
}

function PaymentItem({ p }: { p: View["payments"][number] }) {
  return (
    <HoldLineItem node={p.status === "made" ? "payment" : "planned"}>
      <p className="font-bold">
        {p.status === "made" ? "Payment made" : "Payment planned"}
        {p.amount ? `: ${p.amount}${p.currency ? ` ${p.currency}` : ""}` : ""}
      </p>
      <p className="text-ink-soft">
        {[p.payee && `to ${p.payee}`, p.method && p.method !== "unknown" && METHOD_LABEL[p.method as ClaimPaymentMethod], p.date].filter(Boolean).join(" · ") ||
          "Details not known yet"}
      </p>
    </HoldLineItem>
  );
}

const CHECK_KIND: Record<string, string> = { domain: "Website check", process: "Known process", people: "Asked through a link", call: "Phone check" };

function ClaimCard({ cl, checks, caseId, me, personName }: { cl: View["claims"][number]; checks: View["checks"]; caseId: string; me: string; personName: string }) {
  return (
    <li className="card scroll-mt-24 p-4" id={`claim-${cl.id}`}>
      <details open={Boolean(cl.namedPerson) && !checks.some((k) => k.kind === "people")}>
        <summary className="cursor-pointer list-none">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="font-semibold">{defangText(cl.summary)}</p>
            <StatusBadge status={cl.status as ClaimStatus} />
          </div>
          <p className="mt-1 text-[0.9rem] text-ink-faint">Said by {cl.saidBy} · <span className="underline">Show the quote and checks</span></p>
        </summary>
        <blockquote className="mt-3 border-l-4 border-line pl-3 italic">&ldquo;{defangText(cl.quote)}&rdquo;</blockquote>
        {checks.length === 0 ? (
          <p className="mt-3 text-ink-soft">No automatic check applies to this claim. {cl.namedPerson ? `${cl.namedPerson} could be asked directly.` : "Someone may be able to check it by phone."}</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {checks.map((k) => (
              <li key={k.id} className="rounded-lg bg-sunk p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={k.status as ClaimStatus} />
                  <span className="text-[0.85rem] text-ink-faint">{CHECK_KIND[k.kind] ?? k.kind}</span>
                </div>
                <p className="mt-2">{k.summary}</p>
                <dl className="mt-2 grid gap-1 text-[0.92rem]">
                  <div><dt className="inline font-semibold">What we checked: </dt><dd className="inline">{k.whatWasChecked}</dd></div>
                  <div><dt className="inline font-semibold">What this can&apos;t prove: </dt><dd className="inline">{k.cannotProve}</dd></div>
                  <div><dt className="inline font-semibold">Checked: </dt><dd className="inline">{k.checkedAt.toISOString().slice(0, 16).replace("T", " ")} UTC</dd></div>
                  {k.sourceUrl && (
                    <div>
                      <dt className="inline font-semibold">Source: </dt>
                      <dd className="inline"><a href={k.sourceUrl} target="_blank" rel="noopener noreferrer">{k.sourceTitle ?? k.sourceUrl}</a></dd>
                    </div>
                  )}
                </dl>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {cl.namedPerson && (
            <AskPerson
              caseId={caseId}
              claimId={cl.id}
              name={cl.namedPerson}
              suggestion={`Have you been in touch with ${personName} in the last few days, about money or anything urgent?`}
            />
          )}
          <CallCheck caseId={caseId} claimId={cl.id} org={cl.speakerOrgName} me={me} />
        </div>
        {cl.domains.length > 0 && (
          <form action={recheckClaimAction.bind(null, caseId, cl.id)} className="mt-3">
            <button className="btn btn-quiet">Check the website again</button>
          </form>
        )}
      </details>
    </li>
  );
}
