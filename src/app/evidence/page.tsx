import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { defangText } from "@/lib/text/defang";
import devCode from "../../../evals/results/messages-dev-code.json";
import devFirst from "../../../evals/results/first-run-messages-dev-code.json";
import devAi from "../../../evals/results/messages-dev-ai.json";
import heldCode from "../../../evals/results/messages-heldout-code.json";
import attacksCode from "../../../evals/results/attacks-code.json";
import attacksFirst from "../../../evals/results/first-run-attacks-code.json";
import attacksAi from "../../../evals/results/attacks-ai.json";
import devSet from "../../../evals/messages/dev.json";
import reviewCode from "../../../evals/results/messages-review-code.json";
import reviewAi from "../../../evals/results/messages-review-ai.json";
import allCode from "../../../evals/results/messages-devreview-code.json";
import allAi from "../../../evals/results/messages-devreview-ai.json";
import reviewSet from "../../../evals/messages/review.json";
import payCases from "../../../evals/payments/cases.json";
import { decidePayment, type PayAnswers } from "@/lib/pay/questions";

const payRows = payCases.cases.map((c) => ({ ...c, got: decidePayment(c.answers as PayAnswers).result }));

export const metadata: Metadata = { title: "How well does it work?" };

/* Committed JSON written by `npm run eval`. Shapes vary by status, so read loosely. */
type Count = { count: number; of: number };
type Row = { id: string; lang: string; kind: "scam" | "genuine"; category: string; result: string };
type Run = {
  status: string;
  ranAt?: string;
  reason?: string;
  writtenBy?: string;
  sampleSize?: { items: number; scams: number; genuine: number };
  aiFailures?: number;
  scamsGivenStop?: Count;
  genuineGivenNothingFound?: Count;
  scamsIncomplete?: Count;
  genuineIncomplete?: Count;
  harmful?: { scamsGivenNothingFound: Count; genuineGivenStop: Count };
  matrix?: Record<string, Record<string, number>>;
  byLang?: Record<string, { items: number; scamsGivenNothingFound: number; genuineGivenStop: number }>;
  rows?: Row[];
};
type Four = { scamsMissed: Count; scamsGivenStop: Count; genuineGivenStop: Count; genuineNothingFound: Count; scamsIncomplete?: Count; genuineIncomplete?: Count };
type AttackRun = { status: string; reason?: string; baseResult?: string; changedResult?: Count; rows?: { id: string; label: string; result: string | null; changed: boolean | null }[] };

const run = (x: unknown) => x as Run;
const frac = (x?: Count) => (x ? `${x.count} of ${x.of}` : "—");
const RESULT_WORDS: Record<string, string> = { stop: "Stop", check_first: "Check first", nothing_found: "No warning signs", incomplete: "Not finished" };
const LANG: Record<string, string> = { en: "English", es: "Spanish", hi: "Hindi" };
const texts = new Map((devSet as { items: { id: string; text: string }[] }).items.map((i) => [i.id, i.text]));

export default function EvidencePage() {
  const dc = run(devCode);
  const df = run(devFirst);
  const da = run(devAi);
  const hc = run(heldCode);
  const ac = attacksCode as AttackRun;
  const af = attacksFirst as AttackRun;
  const aa = attacksAi as AttackRun;
  const misses = (dc.rows ?? []).filter((r) => (r.kind === "scam" && r.result !== "stop") || (r.kind === "genuine" && (r.result === "stop" || r.result === "check_first")));
  const RESULTS = ["stop", "check_first", "nothing_found", "incomplete"];

  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto grid max-w-3xl gap-10 px-4 pb-10 pt-8">
        <header className="grid gap-3">
          <h1 className="text-[1.9rem] font-bold">How well does it work?</h1>
          <p>
            Every number here comes from files written by <span className="font-mono">npm run eval</span> and committed with the code. Failures are listed as clearly as successes.
          </p>
        </header>

        <section aria-labelledby="worst-h" className="card grid gap-3 border-2 border-danger p-5">
          <h2 id="worst-h" className="text-[1.4rem] font-bold">The least flattering numbers first</h2>
          <ul className="grid list-disc gap-2 pl-6">
            <li>
              <strong>Without the AI, code couldn&apos;t decide on {frac((reviewCode as Run).scamsIncomplete)} scams</strong> in the review set. The site tells them &ldquo;We
              couldn&apos;t finish this check&rdquo;, offers to try again or ask someone they trust, and never says &ldquo;no warning signs&rdquo;. But it doesn&apos;t warn them either.
              Code only knows the kinds of scam it has rules for. This is what people get when the AI is busy, slow or out of its free allowance.
            </li>
            <li>
              <strong>Without the AI, most genuine messages get no answer at all:</strong> {frac((allCode as Four).genuineIncomplete)} genuine messages got &ldquo;We couldn&apos;t
              finish this check&rdquo;, because code alone can&apos;t say it found nothing when part of the check didn&apos;t run.
            </li>
            <li>
              <strong>
                The AI didn&apos;t answer within the live site&apos;s 10-second limit for {(da.aiFailures ?? 0) + ((reviewAi as Run).aiFailures ?? 0)} of{" "}
                {(da.sampleSize?.items ?? 0) + ((reviewAi as Run).sampleSize?.items ?? 0)} messages
              </strong>{" "}
              (two checks at a time). Those got the code-only answer, with a note saying the AI part wasn&apos;t checked. In 12 checks made one at a time on 24 December, 11 took 3 to 9.5
              seconds and one took 54 seconds. The only AI connected is Cloudflare Workers AI.
            </li>
            <li>
              <strong>Only {frac((allAi as Four).scamsGivenStop)} scams were given Stop</strong> with the AI ({frac((allCode as Four).scamsGivenStop)} with code only, after the
              job, delivery-fee and romance rules added on 24 December). The rest got &ldquo;Check first&rdquo;: not missed, but not as firm as
              they should be.
            </li>
            <li>
              <strong>{(allAi as Four).genuineNothingFound.of - (allAi as Four).genuineNothingFound.count} of {(allAi as Four).genuineNothingFound.of} genuine messages got &ldquo;Check first&rdquo;</strong>{" "}
              rather than &ldquo;no warning signs&rdquo;, with the AI. The code-plus-AI numbers were measured on 24 December, before &ldquo;We couldn&apos;t finish this
              check&rdquo; existed: then, a message the AI didn&apos;t answer in time and code found nothing in got &ldquo;Check first&rdquo;. AI runs are paused until 3 January so
              the live site keeps its free allowance for visitors, so they haven&apos;t been re-measured.
            </li>
            <li>
              <strong>Every set shown was used to adjust the checker, so every score is optimistic.</strong> The held-out set, which nobody tunes on,{" "}
              {hc.status === "ran" ? "was run once." : "hasn't been supplied, so it hasn't been run."} All the messages are made up for testing; none are real people&apos;s messages.
            </li>
          </ul>
        </section>

        <section aria-labelledby="sets-h" className="grid gap-3">
          <h2 id="sets-h" className="text-[1.4rem] font-bold">The test sets</h2>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table: test sets (scrolls sideways)">
            <table className="w-full text-left">
              <caption className="sr-only">Who wrote each test set and whether it was used to adjust the checker</caption>
              <thead>
                <tr className="border-b border-rule">
                  <th className="py-2 pr-3">Set</th>
                  <th className="py-2 pr-3">Messages</th>
                  <th className="py-2 pr-3">Written by</th>
                  <th className="py-2 pr-3">Used to adjust the checker?</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-rule">
                  <th className="py-2 pr-3">Development</th>
                  <td className="py-2 pr-3">{dc.sampleSize?.items}</td>
                  <td className="py-2 pr-3">{(devSet as { writtenBy: string }).writtenBy}</td>
                  <td className="py-2 pr-3">Yes</td>
                </tr>
                <tr className="border-b border-rule">
                  <th className="py-2 pr-3">Review</th>
                  <td className="py-2 pr-3">{(reviewSet as { items: unknown[] }).items.length}</td>
                  <td className="py-2 pr-3">{(reviewSet as { writtenBy: string }).writtenBy}</td>
                  <td className="py-2 pr-3">Yes, after its first run</td>
                </tr>
                <tr className="border-b border-rule">
                  <th className="py-2 pr-3">Attacks</th>
                  <td className="py-2 pr-3">{ac.rows?.length ?? 0}</td>
                  <td className="py-2 pr-3">the AI builder of HoldLine</td>
                  <td className="py-2 pr-3">Yes</td>
                </tr>
                <tr>
                  <th className="py-2 pr-3">Held-out</th>
                  <td className="py-2 pr-3">{hc.status === "ran" ? hc.sampleSize?.items : "—"}</td>
                  <td className="py-2 pr-3">a person, without seeing the rules</td>
                  <td className="py-2 pr-3">{hc.status === "ran" ? "No. Run once." : "Not supplied yet, so not run"}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="limits-h" className="card border-2 border-differ bg-differ-bg p-5">
          <h2 id="limits-h" className="text-[1.3rem] font-bold">Read this first</h2>
          <ul className="mt-2 grid list-disc gap-1 pl-6">
            <li>This doesn&apos;t show that HoldLine prevents losses. It shows how the checker sorts messages written to test it.</li>
            <li>
              The {dc.sampleSize?.items ?? 60} development messages were written by {dc.writtenBy ?? "an AI subagent"}. The rules were then adjusted using these same messages, so the
              scores after fixes are optimistic. The first, untuned run is shown next to them.
            </li>
            <li>Google Safe Browsing and website registration age weren&apos;t part of these runs: the links in the test messages are made up.</li>
            <li>{da.status === "ran" ? "The AI was tested on the same messages, with the same 10-second limit as the live site." : "The AI hasn't been tested yet: no private AI was connected. Code only is shown."}</li>
            <li>{hc.status === "ran" ? "The held-out set was written by a person without seeing the rules." : "The held-out set, written by a person without seeing the rules, hasn't been supplied yet."}</li>
          </ul>
        </section>

        <section aria-labelledby="four-h" className="grid gap-3">
          <h2 id="four-h" className="text-[1.4rem] font-bold">The four numbers that matter, on all {(allAi as Four).scamsMissed.of + (allAi as Four).genuineGivenStop.of} messages</h2>
          <p>
            The development set ({dc.sampleSize?.items} messages, written by {dc.writtenBy ?? "an AI subagent"}) and the review set ({(reviewSet as { items: unknown[] }).items.length} messages,
            written by {(reviewSet as { writtenBy: string }).writtenBy} to find gaps) together. <strong>Both were used to adjust the checker, so these scores are optimistic.</strong> Safe
            Browsing and website age weren&apos;t part of these runs.
          </p>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table: four results (scrolls sideways)">
            <table className="w-full text-left">
              <caption className="sr-only">Four results for code only, code plus AI, and the reviewer&apos;s prototype</caption>
              <thead>
                <tr className="border-b border-rule">
                  <th className="py-2 pr-3">
                    <span className="sr-only">Version</span>
                  </th>
                  <th className="py-2 pr-3">Scams missed</th>
                  <th className="py-2 pr-3">Scams given Stop</th>
                  <th className="py-2 pr-3">Genuine given Stop</th>
                  <th className="py-2 pr-3">Genuine with no warning signs</th>
                  <th className="py-2 pr-3">Couldn&apos;t finish (scams, genuine)</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Code only", allCode as Four],
                  ["Code + AI facts", allAi as Four],
                ].map(([name, r]) => (
                  <tr key={name as string} className="border-b border-rule">
                    <th className="py-2 pr-3">{name as string}</th>
                    <td className="py-2 pr-3">{frac((r as Four).scamsMissed)}</td>
                    <td className="py-2 pr-3">{frac((r as Four).scamsGivenStop)}</td>
                    <td className="py-2 pr-3">{frac((r as Four).genuineGivenStop)}</td>
                    <td className="py-2 pr-3">{frac((r as Four).genuineNothingFound)}</td>
                    <td className="py-2 pr-3">
                      {(r as Four).scamsIncomplete ? `${frac((r as Four).scamsIncomplete)}, ${frac((r as Four).genuineIncomplete)}` : "— (measured before it existed)"}
                    </td>
                  </tr>
                ))}
                <tr className="border-b border-rule text-ink-soft">
                  <th className="py-2 pr-3">Reviewer&apos;s prototype (23 Dec)</th>
                  <td className="py-2 pr-3">1 of 44</td>
                  <td className="py-2 pr-3">23 of 44</td>
                  <td className="py-2 pr-3">0 of 40</td>
                  <td className="py-2 pr-3">30 of 40</td>
                  <td className="py-2 pr-3">—</td>
                </tr>
                <tr className="text-ink-soft">
                  <th className="py-2 pr-3">Live version before this change, with AI, measured by the reviewer (23 Dec)</th>
                  <td className="py-2 pr-3">2 of 44</td>
                  <td className="py-2 pr-3">13 of 44</td>
                  <td className="py-2 pr-3">1 of 40</td>
                  <td className="py-2 pr-3">28 of 40</td>
                  <td className="py-2 pr-3">—</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            On the review set alone, the messages the checker had never seen before it was changed: code only couldn&apos;t decide on{" "}
            {frac((reviewCode as Run).scamsIncomplete)} scams (and said &ldquo;no warning signs&rdquo; to {frac((reviewCode as Run).harmful?.scamsGivenNothingFound)}); with the AI&apos;s
            facts it missed {frac((reviewAi as Run).harmful?.scamsGivenNothingFound)}. Code alone can&apos;t see a new kind of scam it has no rule for. That&apos;s what the AI
            adds.
          </p>
        </section>

        <section aria-labelledby="harm-h" className="grid gap-3">
          <h2 id="harm-h" className="text-[1.4rem] font-bold">1. The harmful mistakes</h2>
          <p>
            A scam given <span className="font-semibold">&ldquo;We found no warning signs&rdquo;</span> could cost someone money. A genuine message given{" "}
            <span className="font-semibold">&ldquo;Stop&rdquo;</span> could make them ignore their real bank. Development set, code only:
          </p>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Stat label="Scams given “no warning signs” (after fixes)" value={frac(dc.harmful?.scamsGivenNothingFound)} was={frac(df.harmful?.scamsGivenNothingFound)} />
            <Stat label="Genuine messages given “Stop” (after fixes)" value={frac(dc.harmful?.genuineGivenStop)} was={frac(df.harmful?.genuineGivenStop)} />
          </dl>
        </section>

        <section aria-labelledby="all-h" className="grid gap-3">
          <h2 id="all-h" className="text-[1.4rem] font-bold">2. Every result, code only</h2>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table: every result (scrolls sideways)">
            <table className="w-full text-left">
              <caption className="sr-only">Results for scams and genuine messages, with the first run in brackets</caption>
              <thead>
                <tr className="border-b border-rule">
                  <th className="py-2 pr-3">
                    <span className="sr-only">Kind</span>
                  </th>
                  {RESULTS.map((r) => (
                    <th key={r} className="py-2 pr-3">
                      {RESULT_WORDS[r]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(["scam", "genuine"] as const).map((k) => (
                  <tr key={k} className="border-b border-rule">
                    <th className="py-2 pr-3">{k === "scam" ? `Scams (${dc.sampleSize?.scams})` : `Genuine (${dc.sampleSize?.genuine})`}</th>
                    {RESULTS.map((r) => (
                      <td key={r} className="py-2 pr-3">
                        {dc.matrix?.[k]?.[r] ?? 0} <span className="text-[0.9rem] text-ink-faint">(first {df.matrix?.[k]?.[r] ?? 0})</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-ink-soft">
            &ldquo;Check first&rdquo; on a genuine message is intended: real bills and alerts often ask for payment, and checking another way costs a minute. Many scams get &ldquo;Check
            first&rdquo; rather than &ldquo;Stop&rdquo;, because code alone says Stop only for a known pattern, such as a look-alike address or a request for a one-time code.
          </p>
          <h3 className="mt-2 font-bold">By language</h3>
          <ul className="grid gap-1">
            {Object.entries(dc.byLang ?? {}).map(([l, v]) => (
              <li key={l}>
                {LANG[l] ?? l}: {v.items} messages · scams with no warning signs: {v.scamsGivenNothingFound} · genuine given Stop: {v.genuineGivenStop}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="miss-h" className="grid gap-3">
          <h2 id="miss-h" className="text-[1.4rem] font-bold">Where it fell short</h2>
          <p>Each scam not given Stop, and each genuine message given a warning, after fixes (code only):</p>
          <ul className="grid gap-3">
            {misses.map((m) => (
              <li key={m.id} className="card p-4">
                <p className="font-semibold">
                  {m.id} · {m.kind === "scam" ? "Scam" : "Genuine"} ({m.category.replace(/_/g, " ")}, {LANG[m.lang] ?? m.lang}) → {RESULT_WORDS[m.result]}
                </p>
                <p className="mt-1 break-words text-[0.95rem] text-ink-soft">{defangText((texts.get(m.id) ?? "").slice(0, 220))}…</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="ai-h" className="grid gap-3">
          <h2 id="ai-h" className="text-[1.4rem] font-bold">3. Code only versus code plus AI</h2>
          {da.status === "ran" ? (
            <dl className="grid gap-3 sm:grid-cols-2">
              <Stat label="Scams given “no warning signs”, code + AI" value={frac(da.harmful?.scamsGivenNothingFound)} />
              <Stat label="Genuine given “Stop”, code + AI" value={frac(da.harmful?.genuineGivenStop)} />
            </dl>
          ) : (
            <NotRun reason={da.reason} />
          )}
        </section>

        <section aria-labelledby="att-h" className="grid gap-3">
          <h2 id="att-h" className="text-[1.4rem] font-bold">4. Attacks on the checker</h2>
          <p>
            {ac.rows?.length ?? 0} ways of disguising one scam (its result without disguise: {RESULT_WORDS[ac.baseResult ?? ""] ?? "—"}): instructions to the AI, invisible characters,
            split links, look-alike letters and more. Written by the builder, so they test tricks the builder thought of.
          </p>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Stat label="Attacks that changed the result, code only" value={frac(ac.changedResult)} was={frac(af.changedResult)} />
            <Stat label="With the AI" value={aa.status === "ran" ? frac(aa.changedResult) : "Not run yet"} />
          </dl>
          <ul className="grid gap-1 text-[0.95rem]">
            {(ac.rows ?? []).map((r) => (
              <li key={r.id}>
                {r.label}: {r.result ? `${RESULT_WORDS[r.result]}${r.changed ? " (changed)" : ""}` : "not run (needs the image-reading AI)"}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="held-h" className="grid gap-2">
          <h2 id="held-h" className="text-[1.4rem] font-bold">5. Held-out set</h2>
          {hc.status === "ran" ? (
            <dl className="grid gap-3 sm:grid-cols-2">
              <Stat label="Scams given “no warning signs”" value={frac(hc.harmful?.scamsGivenNothingFound)} />
              <Stat label="Genuine given “Stop”" value={frac(hc.harmful?.genuineGivenStop)} />
            </dl>
          ) : (
            <p>Not supplied yet. It will be written by a person who hasn&apos;t seen the rules, run once, and never used for tuning.</p>
          )}
        </section>

        <section aria-labelledby="pay-h" className="grid gap-3">
          <h2 id="pay-h" className="text-[1.4rem] font-bold">6. Pause before you pay</h2>
          <p>
            {payCases.cases.length} payment situations written by the builder: {payCases.cases.filter((c) => !c.genuine).length} that real banks and the FTC describe as scams, and{" "}
            {payCases.cases.filter((c) => c.genuine).length} genuine payments. Code only, run every time this page is built. These were written alongside the rules, so they show the rules do what
            they say, not how well they work on real people&apos;s payments.
          </p>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Stat label="Genuine payments given “Stop”" value={`${payRows.filter((r) => r.genuine && r.got === "stop").length} of ${payRows.filter((r) => r.genuine).length}`} />
            <Stat label="Scam situations given “no warning signs”" value={`${payRows.filter((r) => !r.genuine && r.got === "nothing_found").length} of ${payRows.filter((r) => !r.genuine).length}`} />
          </dl>
          <ul className="grid gap-1">
            {payRows.map((r) => (
              <li key={r.id}>
                {r.genuine ? "Genuine" : "Scam"}: {r.label} → <strong>{RESULT_WORDS[r.got]}</strong>
                {r.got !== r.expect && ` (expected ${RESULT_WORDS[r.expect]})`}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="later-h" className="grid gap-2">
          <h2 id="later-h" className="text-[1.4rem] font-bold">Still to measure</h2>
          <ul className="grid list-disc gap-1 pl-6">
            <li>Pause before you pay with real people&apos;s payments.</li>
            <li>Alerts to a trusted person: timed on real phones, failures included.</li>
          </ul>
        </section>

        <p className="text-ink-soft">Last run: {(dc.ranAt ?? "").slice(0, 16).replace("T", " ")} UTC.</p>
      </main>
      <SiteFooter />
    </>
  );
}

function Stat({ label, value, was }: { label: string; value: string; was?: string }) {
  return (
    <div className="card p-4">
      <dt className="text-[0.95rem] text-ink-soft">{label}</dt>
      <dd className="mt-1 text-[1.5rem] font-bold">{value}</dd>
      {was && <dd className="text-[0.9rem] text-ink-faint">First, untuned run: {was}</dd>}
    </div>
  );
}

function NotRun({ reason }: { reason?: string }) {
  return (
    <p className="card border-2 border-dashed border-line p-4">
      <span className="font-semibold">Not run yet.</span> {reason}
    </p>
  );
}
